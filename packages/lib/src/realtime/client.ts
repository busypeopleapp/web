import {
    type SessionEndReason,
    sessionEndReason,
} from '@busypeople/lib/auth/session-end';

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
    seq?: number;
    type: string;
    workspace?: string;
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

interface IRealtimeClientOptions {
    /** Delays between tries: doubling from `min` up to `max`, in ms. */
    backoff?: { max: number; min: number };
    /**
     * Longest wait for a ticket and the socket to open, in ms: past it, the
     * attempt is dropped and retried (a request sent before the page froze
     * may hang until it resumes).
     */
    connectTimeout?: number;
    /** Opens a socket; `new WebSocket(url)` by default. */
    createSocket?: (url: string) => IWebSocketLike;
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
     * The socket is open. `reconnected` when it was open before: what
     * happened meanwhile must be caught up through REST.
     */
    onConnected?: (info: { reconnected: boolean }) => void;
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
    /** The socket URL for a ticket (`wss://<api>/realtime?ticket=…`). */
    socketURL: (ticket: string) => string;
    /** Shortest time between two typing frames for a chat, in ms. */
    typingInterval?: number;
}

/**
 * The realtime socket (§5 of the chats contract): gets a ticket, opens
 * the socket, pings it, notices when it goes silent and reconnects with
 * backoff. Delivery is at most once: after a reconnect, catch up through
 * REST (`onConnected`).
 */
export class RealtimeClient {
    get status(): RealtimeStatus {
        return this.state;
    }
    private attempt = 0;
    // When the current attempt started.
    private connectingSince = 0;
    private connectTimer: ReturnType<typeof setTimeout> | null = null;
    private everOpened = false;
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
            connectTimeout: 15_000,
            createSocket: (url) => new WebSocket(url) as IWebSocketLike,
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
        this.everOpened = false;
        this.setStatus('idle');
    }

    private clearTimers() {
        if (this.connectTimer) clearTimeout(this.connectTimer);
        if (this.pingTimer) clearInterval(this.pingTimer);
        if (this.probeTimer) clearTimeout(this.probeTimer);
        if (this.retryTimer) clearTimeout(this.retryTimer);
        this.connectTimer = null;
        this.pingTimer = null;
        this.probeTimer = null;
        this.retryTimer = null;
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
        this.options.getTicket().then(
            (ticket) => {
                if (run !== this.run) return;
                try {
                    this.open(run, this.options.socketURL(ticket));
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

    private onClose(run: number, code: number, reason?: string) {
        if (run !== this.run) return;
        this.socket = null;
        this.clearTimers();
        const wasOpen = this.state === 'open';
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
        this.options.onFrame(frame);
    }

    private open(run: number, url: string) {
        this.options.logger.debug('opening the socket');
        const socket = this.options.createSocket(url);
        this.socket = socket;
        socket.onopen = () => {
            if (run !== this.run) return;
            const reconnected = this.everOpened;
            this.everOpened = true;
            if (this.connectTimer) clearTimeout(this.connectTimer);
            this.connectTimer = null;
            this.attempt = 0;
            this.lastSeen = Date.now();
            this.idleSent = false;
            this.idleUnknown = false;
            this.options.logger.info(reconnected ? 'reconnected' : 'connected');
            this.setStatus('open');
            // A new socket is active.
            if (this.idle) this.sendIdle();
            this.pingTimer = setInterval(
                () => this.ping(run),
                this.options.pingInterval,
            );
            this.options.onConnected?.({ reconnected });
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
        seq: frame.seq,
        type: frame.type,
        workspace: frame.workspace,
    };
}

/**
 * The realtime socket URL of an API server for a ticket: `wss://` for
 * `https://`, `ws://` for `http://`.
 */
export function realtimeSocketURL(serverURL: string, ticket: string): string {
    const url = new URL(`${serverURL.replace(/\/+$/, '')}/realtime`);
    url.protocol = url.protocol === 'http:' ? 'ws:' : 'wss:';
    url.searchParams.set('ticket', ticket);
    return url.toString();
}
