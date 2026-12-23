import {
    type SessionEndReason,
    sessionEndReason,
} from '@busypeople/lib/auth/session-end';
import { RealtimeCursor } from '@busypeople/lib/realtime/cursor';

import type { Logger } from 'tslog';

/** The logger methods the client writes to. */
type RealtimeLogger = Pick<
    Logger<unknown>,
    'debug' | 'info' | 'trace' | 'warn'
>;

const silentLogger: RealtimeLogger = {
    debug: () => undefined,
    info: () => undefined,
    trace: () => undefined,
    warn: () => undefined,
};

/** A frame of the realtime socket, both ways. */
export interface IRealtimeFrame<T = unknown> {
    chat?: string;
    data?: T;
    /**
     * The id of the change it tells of, on the frames the server can send
     * again after a cut; none on the others (chat events, presence…).
     */
    id?: string;
    seq?: number;
    type: string;
    workspace?: string;
}

/** What a connection follows, once caught up. */
export interface IRealtimeConnection {
    /**
     * Changes may have been missed for good (away for too long, or a
     * server that can't send them again): read what is shown again.
     */
    missed: boolean;
    /**
     * It was connected before. The changes missed since were handed over
     * as frames, unless `missed`; what the server never sends again (chat
     * events, presence…) must be read again.
     */
    reconnected: boolean;
}

/**
 * - `idle`: not started, or stopped.
 * - `connecting`: getting a ticket and opening the socket.
 * - `open`: frames flow.
 * - `reconnecting`: lost, waiting before the next try.
 * - `unavailable`: realtime is disabled on this instance (`501`): poll.
 * - `ended`: the session ended (`4401`): log out.
 */
export type RealtimeStatus =
    'connecting' | 'ended' | 'idle' | 'open' | 'reconnecting' | 'unavailable';

/** Thrown by `getTicket` when the server answers `501 NoRealtime`. */
export class RealtimeUnavailableError extends Error {
    constructor() {
        super('realtime is disabled on this instance');
        this.name = 'RealtimeUnavailableError';
    }
}

/** The part of `WebSocket` the client uses. */
export interface IWebSocketLike {
    close(code?: number, reason?: string): void;
    onclose: ((event: { code: number; reason?: string }) => void) | null;
    onerror: ((event: unknown) => void) | null;
    onmessage: ((event: { data: unknown }) => void) | null;
    onopen: ((event: unknown) => void) | null;
    send(data: string): void;
}

/** Close codes of the realtime socket. */
const CLOSE_CODES = {
    /** The session ended: log out. */
    sessionEnded: 4401,
    /** Removed from a workspace: reconnect, the workspace list changed. */
    workspaceRemoved: 4403,
} as const;

// Closes a socket that went silent; the server never uses it.
const SILENT_CLOSE = 4000;

// Sockets refused in a row before the cursor they gave is dropped: the
// server refuses a bad one with a `400`, which a socket's close can't tell
// from another failure.
const MAX_REFUSED = 3;

interface IRealtimeClientOptions {
    /** Delays between tries: doubling from `min` up to `max`, in ms. */
    backoff?: { max: number; min: number };
    /**
     * How long the server may take to catch up a new socket, in ms: past
     * it, it is taken for one that can't (an older one).
     */
    catchUpTimeout?: number;
    /**
     * Longest wait for a ticket and the socket to open, in ms: past it, the
     * attempt is dropped and retried (a request sent before the page froze
     * may hang until it resumes).
     */
    connectTimeout?: number;
    /** Opens a socket; `new WebSocket(url)` by default. */
    createSocket?: (url: string) => IWebSocketLike;
    /**
     * How far the changes were followed: give the next client the same one
     * for it to catch up. A new one by default.
     */
    cursor?: RealtimeCursor;
    /**
     * Gets a single-use ticket (`POST /realtime/tickets`). Throws
     * {@link RealtimeUnavailableError} on `501`.
     */
    getTicket: () => Promise<string>;
    /** Shortest time between two activity heartbeats, in ms. */
    heartbeatInterval?: number;
    /**
     * Where to log: connections and disconnections at `info`, retries at
     * `debug`, frames at `trace`. Frame contents and tickets are never
     * logged, only frame types and ids. Silent by default.
     */
    logger?: RealtimeLogger;
    /**
     * The socket is open and caught up: the frames of the changes missed
     * came before.
     */
    onConnected?: (info: IRealtimeConnection) => void;
    /** A frame from the server (pongs excluded). */
    onFrame: (frame: IRealtimeFrame) => void;
    /**
     * The session ended (`4401`), and why (the close text; an empty one is
     * `expired`, an unknown one `signed_out`).
     */
    onSessionEnded?: (reason: SessionEndReason) => void;
    onStatus?: (status: RealtimeStatus) => void;
    /** Removed from a workspace (`4403`): the workspace list changed. */
    onWorkspacesChanged?: () => void;
    /** Time between two pings, in ms. */
    pingInterval?: number;
    /**
     * On {@link RealtimeClient.resume}, an open socket silent for this long
     * (ms) is pinged to check it still works.
     */
    probeAfter?: number;
    /** How long a probe ping waits for an answer before reconnecting, in ms. */
    probeTimeout?: number;
    /** Jitter source, `Math.random` by default. */
    random?: () => number;
    /** A socket silent this long (ms) is considered lost. */
    silenceTimeout?: number;
    /**
     * The socket URL for a ticket (`wss://<api>/realtime?ticket=…`), and
     * for the cursor to catch up from, if any (`&last_event_id=…`).
     */
    socketURL: (ticket: string, lastEventId?: string) => string;
    /** Shortest time between two typing frames for a chat, in ms. */
    typingInterval?: number;
}

/**
 * The realtime socket (§5 of the chats contract): gets a ticket, opens
 * the socket, pings it, notices when it goes silent and reconnects with
 * backoff.
 *
 * After a cut, the server sends the changes missed again, from the cursor
 * (the last change handled): each is delivered at least once, some twice.
 * They are held until all came (`realtime.ready`), then handed over in one
 * go, before `onConnected`. When some can't be sent again (`realtime.gap`,
 * or a server from before cursors), `onConnected` says `missed`. Frames
 * without an `id` (chat events, presence, typing…) are delivered at most
 * once: after a reconnect, read them again through REST.
 */
export class RealtimeClient {
    get status(): RealtimeStatus {
        return this.state;
    }
    private attempt = 0;
    // When the current attempt started.
    private connectingSince = 0;
    private connectTimer: ReturnType<typeof setTimeout> | null = null;
    // The server said (`realtime.gap`) it can't send all that was missed.
    private gap = false;
    // The frames of the catch-up in progress, null outside of one.
    private held: IRealtimeFrame[] | null = null;
    // Whether the user is idle here, as last told by `setIdle`.
    private idle = false;
    // An idle frame was sent on this socket: an `unknown_type` error may
    // answer it.
    private idleSent = false;
    // The socket's server answered an idle frame with `unknown_type`: it
    // predates them, they are no longer sent to it.
    private idleUnknown = false;
    private lastHeartbeat = -Infinity;
    private lastSeen = 0;
    private readonly options: Required<
        Omit<
            IRealtimeClientOptions,
            | 'onConnected'
            | 'onSessionEnded'
            | 'onStatus'
            | 'onWorkspacesChanged'
        >
    > &
        IRealtimeClientOptions;
    private pingTimer: ReturnType<typeof setInterval> | null = null;
    private probeTimer: ReturnType<typeof setTimeout> | null = null;
    // This socket's `realtime.ready` came: ids may move the cursor.
    private ready = false;
    private readyTimer: ReturnType<typeof setTimeout> | null = null;
    // Sockets with a cursor closed before opening, in a row.
    private refused = 0;
    private retryTimer: ReturnType<typeof setTimeout> | null = null;
    // Bumped by every connect and stop: callbacks of older sockets are
    // ignored.
    private run = 0;
    private socket: IWebSocketLike | null = null;
    private state: RealtimeStatus = 'idle';

    private readonly typing = new Map<string, number>();

    constructor(options: IRealtimeClientOptions) {
        this.options = {
            backoff: { max: 30_000, min: 1_000 },
            // Longer than the 15 s the server gives itself.
            catchUpTimeout: 20_000,
            connectTimeout: 15_000,
            createSocket: (url) => new WebSocket(url) as IWebSocketLike,
            cursor: new RealtimeCursor(),
            heartbeatInterval: 20_000,
            logger: silentLogger,
            pingInterval: 25_000,
            probeAfter: 5_000,
            probeTimeout: 4_000,
            random: Math.random,
            silenceTimeout: 60_000,
            typingInterval: 2_000,
            // An option given as `undefined` keeps its default.
            ...(Object.fromEntries(
                Object.entries(options).filter(([, v]) => v !== undefined),
            ) as IRealtimeClientOptions),
        };
    }

    /**
     * Tells the server the user is active, at most every
     * `heartbeatInterval`. Returns whether a frame was sent.
     */
    heartbeat(): boolean {
        const now = Date.now();
        if (now - this.lastHeartbeat < this.options.heartbeatInterval) {
            return false;
        }
        if (this.send({ type: 'presence.heartbeat' })) {
            this.lastHeartbeat = now;
            return true;
        }
        return false;
    }

    /** Tries again now when waiting to reconnect (back online…). */
    reconnectNow() {
        if (this.state === 'reconnecting') {
            this.options.logger.debug('reconnecting now');
            this.attempt = 0;
            this.connect();
        }
    }

    /**
     * The page came back (shown again, resumed, back online): its socket
     * may have died without a close, or an attempt may hang. Tries again
     * now when waiting to reconnect; restarts an attempt that hangs;
     * pings an open socket silent for a while, and reconnects when it
     * doesn't answer (or at once when silent past `silenceTimeout`).
     */
    resume() {
        const now = Date.now();
        switch (this.state) {
            case 'reconnecting':
                this.reconnectNow();
                return;
            case 'connecting':
                if (now - this.connectingSince >= this.options.probeAfter) {
                    this.options.logger.debug(
                        'an attempt hangs on resume, starting again',
                    );
                    this.dropAttempt();
                    this.attempt = 0;
                    this.connect();
                }
                return;
            case 'open': {
                const silentFor = now - this.lastSeen;
                if (silentFor >= this.options.silenceTimeout) {
                    this.dropSilent(this.run, silentFor);
                } else if (
                    silentFor >= this.options.probeAfter &&
                    !this.probeTimer
                ) {
                    this.probe(this.run);
                }
                return;
            }
            default:
        }
    }

    /** Sends a frame when the socket is open; returns whether it was. */
    send(frame: IRealtimeFrame): boolean {
        if (this.state !== 'open' || !this.socket) return false;
        this.options.logger.trace('frame sent', describeFrame(frame));
        this.socket.send(JSON.stringify(frame));
        return true;
    }

    /**
     * Says the user is typing in a chat (or one of its threads), at most
     * every `typingInterval` for each. Returns whether a frame was sent.
     */
    sendTyping(workspace: string, chat: string, thread?: string): boolean {
        const key = `${workspace}/${chat}/${thread ?? ''}`;
        const now = Date.now();
        if (
            now - (this.typing.get(key) ?? -Infinity) <
            this.options.typingInterval
        ) {
            return false;
        }
        const sent = this.send({
            chat,
            data: thread ? { thread } : {},
            type: 'typing',
            workspace,
        });
        if (sent) this.typing.set(key, now);
        return sent;
    }

    /**
     * Tells the server whether the user is idle on this device
     * (`presence.idle`) or back (`presence.active`), once for each change.
     * A socket opens active: one that opens while idle says it at once.
     * The server shows the user away once every socket of theirs is idle.
     */
    setIdle(idle: boolean) {
        if (this.idle === idle) return;
        this.idle = idle;
        this.sendIdle();
    }

    /** Connects, unless already started. */
    start() {
        if (this.state === 'idle') {
            this.connect();
        }
    }

    /** Closes the socket and stops reconnecting. */
    stop() {
        if (this.state !== 'idle') {
            this.options.logger.info('disconnected by the client');
        }
        this.run++;
        this.clearTimers();
        const socket = this.socket;
        this.socket = null;
        socket?.close(1000);
        this.setStatus('idle');
    }

    // Caught up, or nothing to catch up on: tells it.
    private announce() {
        const { cursor } = this.options;
        const reconnected = cursor.connected;
        const missed = this.gap || cursor.lost;
        cursor.connected = true;
        cursor.lost = false;
        this.attempt = 0;
        this.options.logger.info(reconnected ? 'reconnected' : 'connected', {
            missed,
        });
        this.options.onConnected?.({ missed, reconnected });
    }

    private clearTimers() {
        if (this.connectTimer) clearTimeout(this.connectTimer);
        if (this.pingTimer) clearInterval(this.pingTimer);
        if (this.probeTimer) clearTimeout(this.probeTimer);
        if (this.readyTimer) clearTimeout(this.readyTimer);
        if (this.retryTimer) clearTimeout(this.retryTimer);
        this.connectTimer = null;
        this.pingTimer = null;
        this.probeTimer = null;
        this.readyTimer = null;
        this.retryTimer = null;
        // An unfinished catch-up is forgotten: the next one starts again
        // from the same cursor.
        this.held = null;
    }

    private connect() {
        const run = ++this.run;
        this.clearTimers();
        this.setStatus('connecting');
        this.connectingSince = Date.now();
        this.connectTimer = setTimeout(() => {
            if (run !== this.run || this.state !== 'connecting') return;
            this.options.logger.debug('connecting timed out, trying again', {
                timeoutMs: this.options.connectTimeout,
            });
            this.dropAttempt();
            this.retry();
        }, this.options.connectTimeout);
        this.options.logger.debug('getting a ticket', {
            attempt: this.attempt,
        });
        const { cursor, getTicket } = this.options;
        const loading = cursor.load();
        (loading ? loading.then(getTicket) : getTicket()).then(
            (ticket) => {
                if (run !== this.run) return;
                try {
                    const from = cursor.value ?? undefined;
                    this.open(
                        run,
                        this.options.socketURL(ticket, from),
                        !!from,
                    );
                } catch (error) {
                    // A bad URL, or a socket the browser refuses.
                    this.options.logger.warn('could not open the socket', {
                        message:
                            error instanceof Error
                                ? error.message
                                : String(error),
                    });
                    this.socket = null;
                    this.retry();
                }
            },
            (error: unknown) => {
                if (run !== this.run) return;
                if (error instanceof RealtimeUnavailableError) {
                    this.options.logger.info(
                        'realtime is disabled on this instance, not connecting',
                    );
                    this.setStatus('unavailable');
                } else {
                    this.options.logger.debug('could not get a ticket', {
                        message:
                            error instanceof Error
                                ? error.message
                                : String(error),
                    });
                    this.retry();
                }
            },
        );
    }

    // Hands a frame over, then moves the cursor past it. A listener that
    // fails doesn't stop the frames after it.
    private deliver(frame: IRealtimeFrame) {
        try {
            this.options.onFrame(frame);
        } catch (error) {
            this.options.logger.warn('a frame could not be handled', {
                message: error instanceof Error ? error.message : String(error),
                type: frame.type,
            });
        }
        if (this.ready) this.options.cursor.advance(frame.id);
    }

    // Forgets the attempt in progress: a late ticket or socket is ignored.
    private dropAttempt() {
        this.run++;
        const socket = this.socket;
        this.socket = null;
        socket?.close(SILENT_CLOSE);
    }

    // Drops an open socket that went silent, and reconnects.
    private dropSilent(run: number, silentForMs: number) {
        if (run !== this.run || !this.socket) return;
        this.options.logger.warn('the socket went silent, reconnecting', {
            silentForMs,
        });
        const socket = this.socket;
        this.onClose(run, SILENT_CLOSE);
        socket.close(SILENT_CLOSE);
    }

    // The catch-up is over: hands over what it brought, all at once for
    // the screens to read again only once, then says it.
    private finishCatchUp(run: number) {
        const frames = this.held ?? [];
        this.held = null;
        if (this.readyTimer) clearTimeout(this.readyTimer);
        this.readyTimer = null;
        for (const frame of frames) {
            this.deliver(frame);
            // Stopped by a listener: the next client catches up again.
            if (run !== this.run) return false;
        }
        return true;
    }

    private onClose(run: number, code: number, reason?: string) {
        if (run !== this.run) return;
        this.socket = null;
        this.clearTimers();
        const wasOpen = this.state === 'open';
        if (!wasOpen && this.options.cursor.value) {
            this.refused++;
            if (this.refused >= MAX_REFUSED) {
                this.options.logger.debug(
                    'sockets refused in a row, dropping the cursor',
                );
                this.refused = 0;
                this.options.cursor.drop();
            }
        }
        if (wasOpen) {
            this.options.logger.info('disconnected', {
                code,
                reason: closeReason(code),
            });
        } else {
            this.options.logger.debug('socket closed before opening', { code });
        }
        if (code === CLOSE_CODES.sessionEnded) {
            const why = sessionEndReason(reason);
            this.options.logger.info('the server ended the session', {
                reason: why,
            });
            this.setStatus('ended');
            this.options.onSessionEnded?.(why);
        } else if (code === CLOSE_CODES.workspaceRemoved) {
            this.options.logger.info(
                'removed from a workspace, reconnecting with a new ticket',
            );
            this.options.onWorkspacesChanged?.();
            this.connect();
        } else {
            this.retry();
        }
    }

    private onMessage(data: unknown) {
        this.lastSeen = Date.now();
        if (typeof data !== 'string') {
            this.options.logger.debug('ignored a binary frame');
            return;
        }
        let frame: IRealtimeFrame;
        try {
            frame = JSON.parse(data) as IRealtimeFrame;
        } catch {
            this.options.logger.debug('ignored a frame that is not JSON');
            return;
        }
        if (typeof frame?.type !== 'string') {
            this.options.logger.debug('ignored a frame without a type');
            return;
        }
        this.options.logger.trace('frame received', describeFrame(frame));
        if (frame.type === 'pong') return;
        if (
            frame.type === 'error' &&
            this.idleSent &&
            (frame.data as { code?: unknown } | undefined)?.code ===
                'unknown_type'
        ) {
            // A server from before idle frames: it keeps the socket open.
            this.options.logger.debug(
                'the server does not know idle frames, no longer sending them',
            );
            this.idleUnknown = true;
            this.idleSent = false;
            return;
        }
        if (frame.type === 'realtime.gap') {
            this.gap = true;
        } else if (frame.type === 'realtime.ready') {
            this.onReady(frame);
        } else if (this.held) {
            this.held.push(frame);
        } else {
            this.deliver(frame);
        }
    }

    // The catch-up is over (or none was asked): the server's new cursor.
    private onReady(frame: IRealtimeFrame) {
        const { cursor } = this.options;
        const catchingUp = !!this.held;
        if (catchingUp && !this.finishCatchUp(this.run)) return;
        this.ready = true;
        const id = (frame.data as undefined | { last_event_id?: unknown })
            ?.last_event_id;
        // After a gap, the old cursor may be wrong (from the future).
        if (this.gap) cursor.reset(id);
        else cursor.advance(id);
        if (catchingUp) this.announce();
    }

    // `catchingUp`: the URL gives a cursor.
    private open(run: number, url: string, catchingUp: boolean) {
        this.options.logger.debug('opening the socket');
        const socket = this.options.createSocket(url);
        this.socket = socket;
        socket.onopen = () => {
            if (run !== this.run) return;
            if (this.connectTimer) clearTimeout(this.connectTimer);
            this.connectTimer = null;
            this.refused = 0;
            this.gap = false;
            this.ready = false;
            this.lastSeen = Date.now();
            this.idleSent = false;
            this.idleUnknown = false;
            if (catchingUp) {
                // The tries go on being spaced until it is over: a server
                // that fails to catch up closes the socket.
                this.held = [];
                this.readyTimer = setTimeout(() => {
                    if (run !== this.run) return;
                    this.options.logger.debug(
                        'no catch-up from the server, dropping the cursor',
                    );
                    this.options.cursor.drop();
                    if (this.finishCatchUp(run)) this.announce();
                }, this.options.catchUpTimeout);
            } else if (this.options.cursor.connected) {
                // Connected before without getting a cursor: an older
                // server, or a cut before it came.
                this.options.cursor.lost = true;
            }
            this.setStatus('open');
            // A new socket is active.
            if (this.idle) this.sendIdle();
            this.pingTimer = setInterval(
                () => this.ping(run),
                this.options.pingInterval,
            );
            if (!catchingUp) this.announce();
        };
        socket.onmessage = (event) => {
            if (run === this.run) this.onMessage(event.data);
        };
        socket.onclose = (event) => this.onClose(run, event.code, event.reason);
        socket.onerror = () => undefined;
    }

    private ping(run: number) {
        if (run !== this.run || !this.socket) return;
        if (Date.now() - this.lastSeen >= this.options.silenceTimeout) {
            // Lost without a close: drop it and reconnect.
            this.dropSilent(run, Date.now() - this.lastSeen);
            return;
        }
        this.send({ type: 'ping' });
    }

    // Pings now, and drops the socket when nothing comes back in time.
    private probe(run: number) {
        const sentAt = Date.now();
        this.options.logger.debug('checking the socket on resume');
        this.send({ type: 'ping' });
        this.probeTimer = setTimeout(() => {
            this.probeTimer = null;
            if (this.lastSeen < sentAt) {
                this.dropSilent(run, Date.now() - this.lastSeen);
            }
        }, this.options.probeTimeout);
    }

    private retry() {
        this.run++;
        this.setStatus('reconnecting');
        const { max, min } = this.options.backoff;
        const base = Math.min(max, min * 2 ** this.attempt);
        this.attempt++;
        // Up to 20% less, so clients don't all come back at once.
        const delay = base * (1 - 0.2 * this.options.random());
        this.options.logger.debug('next try scheduled', {
            attempt: this.attempt,
            delayMs: Math.round(delay),
        });
        this.retryTimer = setTimeout(() => this.connect(), delay);
    }

    // Tells the open socket whether the user is idle.
    private sendIdle() {
        if (this.idleUnknown) return;
        if (
            this.send({
                type: this.idle ? 'presence.idle' : 'presence.active',
            })
        ) {
            this.idleSent = true;
        }
    }

    private setStatus(status: RealtimeStatus) {
        if (this.state !== status) {
            this.state = status;
            this.options.onStatus?.(status);
        }
    }
}

/** Why the socket closed, for logs. */
function closeReason(code: number): string {
    switch (code) {
        case 1001:
            return 'server stopping';
        case 1006:
            return 'connection lost';
        case 1008:
            return 'too slow to read';
        case CLOSE_CODES.sessionEnded:
            return 'session ended';
        case CLOSE_CODES.workspaceRemoved:
            return 'removed from a workspace';
        case SILENT_CLOSE:
            return 'silent';
        default:
            return 'other';
    }
}

/** What a frame is about, without its contents (they hold user data). */
function describeFrame(frame: IRealtimeFrame) {
    const data = frame.data as { type?: unknown } | undefined;
    return {
        chat: frame.chat,
        // The chat event's own type (message.created…).
        event: typeof data?.type === 'string' ? data.type : undefined,
        id: frame.id,
        seq: frame.seq,
        type: frame.type,
        workspace: frame.workspace,
    };
}

/**
 * The realtime socket URL of an API server for a ticket: `wss://` for
 * `https://`, `ws://` for `http://`. With `lastEventId`, the server sends
 * the changes since that one again.
 */
export function realtimeSocketURL(
    serverURL: string,
    ticket: string,
    lastEventId?: string,
): string {
    const url = new URL(`${serverURL.replace(/\/+$/, '')}/realtime`);
    url.protocol = url.protocol === 'http:' ? 'ws:' : 'wss:';
    url.searchParams.set('ticket', ticket);
    if (lastEventId) url.searchParams.set('last_event_id', lastEventId);
    return url.toString();
}
