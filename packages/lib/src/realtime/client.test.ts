import {
    type IRealtimeConnection,
    type IRealtimeFrame,
    type IWebSocketLike,
    RealtimeClient,
    type RealtimeStatus,
    RealtimeUnavailableError,
    realtimeSocketURL,
} from '@busypeople/lib/realtime/client';
import { RealtimeCursor } from '@busypeople/lib/realtime/cursor';

import { afterEach, beforeEach, describe, it, vi } from 'vitest';

class FakeSocket implements IWebSocketLike {
    closed: number | undefined;
    onclose: ((event: { code: number; reason?: string }) => void) | null = null;
    onerror: ((event: unknown) => void) | null = null;
    onmessage: ((event: { data: unknown }) => void) | null = null;
    onopen: ((event: unknown) => void) | null = null;
    sent: IRealtimeFrame[] = [];

    constructor(readonly url: string) {}

    close(code?: number) {
        this.closed = code;
    }
    receive(frame: IRealtimeFrame | string) {
        this.onmessage?.({
            data: typeof frame === 'string' ? frame : JSON.stringify(frame),
        });
    }
    send(data: string) {
        this.sent.push(JSON.parse(data) as IRealtimeFrame);
    }
    serverClose(code: number, reason?: string) {
        this.onclose?.({ code, reason });
    }
}

function setup(getTicket?: () => Promise<string>, cursor?: RealtimeCursor) {
    const sockets: FakeSocket[] = [];
    const frames: IRealtimeFrame[] = [];
    const statuses: RealtimeStatus[] = [];
    const connected: boolean[] = [];
    const connections: IRealtimeConnection[] = [];
    const calls = { ended: 0, reasons: [] as string[], workspaces: 0 };
    let tickets = 0;
    const client = new RealtimeClient({
        createSocket: (url) => {
            const socket = new FakeSocket(url);
            sockets.push(socket);
            return socket;
        },
        cursor,
        getTicket: getTicket ?? (() => Promise.resolve(`t${++tickets}`)),
        onConnected: (info) => {
            connected.push(info.reconnected);
            connections.push(info);
        },
        onFrame: (frame) => frames.push(frame),
        onSessionEnded: (reason) => {
            calls.ended++;
            calls.reasons.push(reason);
        },
        onStatus: (status) => statuses.push(status),
        onWorkspacesChanged: () => calls.workspaces++,
        random: () => 0,
        socketURL: (ticket, lastEventId) =>
            realtimeSocketURL('https://api', ticket, lastEventId),
    });
    // Opens the latest socket once the ticket promise settled.
    const open = async () => {
        await vi.advanceTimersByTimeAsync(0);
        sockets.at(-1)!.onopen?.({});
        return sockets.at(-1)!;
    };
    return {
        calls,
        client,
        connected,
        connections,
        frames,
        open,
        sockets,
        statuses,
    };
}

// Fake timers are global: these tests run one after the other.
describe('@busypeople/lib/realtime/client', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it('connects with a ticket and passes frames on', async ({ expect }) => {
        const { client, connected, frames, open, statuses } = setup();
        client.start();
        const socket = await open();
        expect(socket.url).toBe('wss://api/realtime?ticket=t1');
        expect(statuses).toEqual(['connecting', 'open']);
        expect(connected).toEqual([false]);
        socket.receive({ data: { user: 'u' }, type: 'presence' });
        socket.receive({ type: 'pong' });
        socket.receive('not json');
        expect(frames).toEqual([{ data: { user: 'u' }, type: 'presence' }]);
    });

    it('reconnects with backoff and reports it', async ({ expect }) => {
        const { client, connected, open, sockets, statuses } = setup();
        client.start();
        (await open()).serverClose(1001);
        expect(statuses.at(-1)).toBe('reconnecting');
        await vi.advanceTimersByTimeAsync(999);
        expect(sockets).toHaveLength(1);
        await vi.advanceTimersByTimeAsync(1);
        await open();
        expect(sockets).toHaveLength(2);
        expect(sockets[1].url).toContain('t2');
        expect(connected).toEqual([false, true]);
    });

    it('doubles the delay up to the max', async ({ expect }) => {
        let fail = true;
        const { client, sockets } = setup(() =>
            fail ? Promise.reject(new Error('down')) : Promise.resolve('t'),
        );
        client.start();
        await vi.advanceTimersByTimeAsync(0);
        // Tries at +1 s, +2 s, +4 s.
        await vi.advanceTimersByTimeAsync(1000 + 2000);
        fail = false;
        await vi.advanceTimersByTimeAsync(3999);
        expect(sockets).toHaveLength(0);
        await vi.advanceTimersByTimeAsync(1);
        expect(sockets).toHaveLength(1);
    });

    it('stops on 501', async ({ expect }) => {
        const { client, sockets, statuses } = setup(() =>
            Promise.reject(new RealtimeUnavailableError()),
        );
        client.start();
        await vi.advanceTimersByTimeAsync(60_000);
        expect(statuses).toEqual(['connecting', 'unavailable']);
        expect(sockets).toHaveLength(0);
    });

    it('ends the session on 4401', async ({ expect }) => {
        const { calls, client, open, sockets, statuses } = setup();
        client.start();
        (await open()).serverClose(4401);
        await vi.advanceTimersByTimeAsync(60_000);
        expect(statuses.at(-1)).toBe('ended');
        expect(calls.ended).toBe(1);
        expect(calls.reasons).toEqual(['expired']);
        expect(sockets).toHaveLength(1);
    });

    it('says why the session ended', async ({ expect }) => {
        const { calls, client, open } = setup();
        client.start();
        (await open()).serverClose(4401, 'password_changed');
        await vi.advanceTimersByTimeAsync(0);
        expect(calls.reasons).toEqual(['password_changed']);
    });

    it('reads an unknown reason as a sign-out', async ({ expect }) => {
        const { calls, client, open } = setup();
        client.start();
        (await open()).serverClose(4401, 'revoked_by_robot');
        await vi.advanceTimersByTimeAsync(0);
        expect(calls.reasons).toEqual(['signed_out']);
    });

    it('reconnects at once on 4403', async ({ expect }) => {
        const { calls, client, open, sockets } = setup();
        client.start();
        (await open()).serverClose(4403);
        await vi.advanceTimersByTimeAsync(0);
        expect(calls.workspaces).toBe(1);
        expect(sockets).toHaveLength(2);
    });

    it('pings, and drops a silent socket', async ({ expect }) => {
        const { client, open, sockets, statuses } = setup();
        client.start();
        const socket = await open();
        await vi.advanceTimersByTimeAsync(25_000);
        expect(socket.sent).toEqual([{ type: 'ping' }]);
        await vi.advanceTimersByTimeAsync(50_000);
        expect(socket.closed).toBe(4000);
        expect(statuses.at(-1)).toBe('reconnecting');
        await vi.advanceTimersByTimeAsync(1000);
        expect(sockets).toHaveLength(2);
    });

    it('on resume, pings a quiet socket and drops it without an answer', async ({
        expect,
    }) => {
        const { client, open, sockets, statuses } = setup();
        client.start();
        const socket = await open();
        await vi.advanceTimersByTimeAsync(10_000);
        client.resume();
        expect(socket.sent).toEqual([{ type: 'ping' }]);
        // A second resume meanwhile doesn't ping again.
        client.resume();
        expect(socket.sent).toHaveLength(1);
        await vi.advanceTimersByTimeAsync(4_000);
        expect(socket.closed).toBe(4000);
        expect(statuses.at(-1)).toBe('reconnecting');
        await vi.advanceTimersByTimeAsync(1_000);
        expect(sockets).toHaveLength(2);
    });

    it('on resume, keeps a socket that answers the ping', async ({
        expect,
    }) => {
        const { client, open, statuses } = setup();
        client.start();
        const socket = await open();
        await vi.advanceTimersByTimeAsync(10_000);
        client.resume();
        socket.receive({ type: 'pong' });
        await vi.advanceTimersByTimeAsync(4_000);
        expect(socket.closed).toBeUndefined();
        expect(statuses.at(-1)).toBe('open');
    });

    it('on resume, leaves a socket that just spoke alone', async ({
        expect,
    }) => {
        const { client, open } = setup();
        client.start();
        const socket = await open();
        await vi.advanceTimersByTimeAsync(1_000);
        client.resume();
        expect(socket.sent).toEqual([]);
    });

    it('on resume, drops a socket silent for long at once', async ({
        expect,
    }) => {
        const { client, open, statuses } = setup();
        client.start();
        const socket = await open();
        // Frozen: the clock moved, no timer ran.
        vi.setSystemTime(Date.now() + 120_000);
        client.resume();
        expect(socket.closed).toBe(4000);
        expect(statuses.at(-1)).toBe('reconnecting');
    });

    it('on resume, starts a hanging attempt again', async ({ expect }) => {
        let calls = 0;
        const { client, open, sockets, statuses } = setup(() =>
            ++calls === 1
                ? new Promise<string>(() => undefined)
                : Promise.resolve(`t${calls}`),
        );
        client.start();
        await vi.advanceTimersByTimeAsync(6_000);
        expect(sockets).toHaveLength(0);
        client.resume();
        expect(calls).toBe(2);
        const socket = await open();
        expect(socket.url).toContain('t2');
        expect(statuses.at(-1)).toBe('open');
    });

    it('on resume, lets a recent attempt go on', async ({ expect }) => {
        let calls = 0;
        const { client } = setup(() => {
            calls++;
            return new Promise<string>(() => undefined);
        });
        client.start();
        await vi.advanceTimersByTimeAsync(1_000);
        client.resume();
        expect(calls).toBe(1);
    });

    it('retries a ticket that never comes', async ({ expect }) => {
        let calls = 0;
        const { client, statuses } = setup(() => {
            calls++;
            return new Promise<string>(() => undefined);
        });
        client.start();
        await vi.advanceTimersByTimeAsync(14_999);
        expect(statuses.at(-1)).toBe('connecting');
        await vi.advanceTimersByTimeAsync(1);
        expect(statuses.at(-1)).toBe('reconnecting');
        await vi.advanceTimersByTimeAsync(1_000);
        expect(calls).toBe(2);
    });

    it('drops a socket that never opens', async ({ expect }) => {
        const { client, sockets, statuses } = setup();
        client.start();
        await vi.advanceTimersByTimeAsync(15_000);
        expect(sockets[0].closed).toBe(4000);
        expect(statuses.at(-1)).toBe('reconnecting');
        // Opening late changes nothing.
        sockets[0].onopen?.({});
        expect(statuses.at(-1)).toBe('reconnecting');
        await vi.advanceTimersByTimeAsync(1_000);
        expect(sockets).toHaveLength(2);
    });

    it('cancels the timeout once open', async ({ expect }) => {
        const { client, open, statuses } = setup();
        client.start();
        const socket = await open();
        socket.receive({ type: 'pong' });
        await vi.advanceTimersByTimeAsync(20_000);
        expect(socket.closed).toBeUndefined();
        expect(statuses).toEqual(['connecting', 'open']);
    });

    it('throttles typing per chat and thread', async ({ expect }) => {
        const { client, open } = setup();
        expect(client.sendTyping('w', 'c')).toBe(false);
        client.start();
        const socket = await open();
        expect(client.sendTyping('w', 'c')).toBe(true);
        expect(client.sendTyping('w', 'c')).toBe(false);
        expect(client.sendTyping('w', 'c', 'r')).toBe(true);
        await vi.advanceTimersByTimeAsync(2000);
        expect(client.sendTyping('w', 'c')).toBe(true);
        expect(socket.sent).toEqual([
            { chat: 'c', data: {}, type: 'typing', workspace: 'w' },
            {
                chat: 'c',
                data: { thread: 'r' },
                type: 'typing',
                workspace: 'w',
            },
            { chat: 'c', data: {}, type: 'typing', workspace: 'w' },
        ]);
    });

    it('throttles heartbeats', async ({ expect }) => {
        const { client, open } = setup();
        client.start();
        const socket = await open();
        expect(client.heartbeat()).toBe(true);
        expect(client.heartbeat()).toBe(false);
        await vi.advanceTimersByTimeAsync(20_000);
        expect(client.heartbeat()).toBe(true);
        expect(socket.sent.filter((f) => f.type !== 'ping')).toHaveLength(2);
    });

    it('says once when the user is idle, and when back', async ({ expect }) => {
        const { client, open } = setup();
        client.start();
        const socket = await open();
        client.setIdle(true);
        client.setIdle(true);
        client.setIdle(false);
        client.setIdle(false);
        expect(socket.sent.filter((f) => f.type !== 'ping')).toEqual([
            { type: 'presence.idle' },
            { type: 'presence.active' },
        ]);
    });

    it('says again it is idle on a new socket', async ({ expect }) => {
        const { client, open, sockets } = setup();
        client.start();
        (await open()).serverClose(1001);
        // Idle while away: said once the next socket opens.
        client.setIdle(true);
        await vi.advanceTimersByTimeAsync(1000);
        const socket = await open();
        expect(sockets).toHaveLength(2);
        expect(socket.sent).toEqual([{ type: 'presence.idle' }]);
        // Still idle, lost again: said on the next one too.
        socket.serverClose(1001);
        await vi.advanceTimersByTimeAsync(1000);
        expect((await open()).sent).toEqual([{ type: 'presence.idle' }]);
    });

    it('says nothing on a new socket while active', async ({ expect }) => {
        const { client, open } = setup();
        client.start();
        const first = await open();
        client.setIdle(true);
        client.setIdle(false);
        first.serverClose(1001);
        await vi.advanceTimersByTimeAsync(1000);
        expect((await open()).sent).toEqual([]);
    });

    it('ignores a server that does not know idle frames', async ({
        expect,
    }) => {
        const { client, frames, open } = setup();
        client.start();
        const socket = await open();
        client.setIdle(true);
        socket.receive({ data: { code: 'unknown_type' }, type: 'error' });
        expect(frames).toEqual([]);
        // Not sent again to that server.
        client.setIdle(false);
        expect(socket.sent).toEqual([{ type: 'presence.idle' }]);
        // Other errors still come through.
        socket.receive({ data: { code: 'invalid_frame' }, type: 'error' });
        expect(frames).toHaveLength(1);
    });

    it('logs connections at info and frames at trace, without contents', async ({
        expect,
    }) => {
        const lines: [string, string, unknown?][] = [];
        const log =
            (level: string) =>
            (...args: unknown[]) => {
                lines.push([level, args[0] as string, args[1]]);
                return undefined;
            };
        const sockets: FakeSocket[] = [];
        const client = new RealtimeClient({
            createSocket: (url) => {
                const socket = new FakeSocket(url);
                sockets.push(socket);
                return socket;
            },
            getTicket: () => Promise.resolve('secret-ticket'),
            logger: {
                debug: log('debug'),
                info: log('info'),
                trace: log('trace'),
                warn: log('warn'),
            },
            onFrame: () => undefined,
            random: () => 0,
            socketURL: (ticket) => `wss://api/realtime?ticket=${ticket}`,
        });
        client.start();
        await vi.advanceTimersByTimeAsync(0);
        sockets[0].onopen?.({});
        sockets[0].receive({
            chat: 'c',
            data: {
                data: { body: 'private words' },
                seq: 3,
                type: 'message.created',
            },
            seq: 3,
            type: 'chat.event',
        });
        sockets[0].serverClose(1001);
        await vi.advanceTimersByTimeAsync(1000);
        sockets[1].onopen?.({});
        client.stop();

        const info = lines.filter(([level]) => level === 'info');
        expect(info.map(([, message]) => message)).toEqual([
            'connected',
            'disconnected',
            'reconnected',
            'disconnected by the client',
        ]);
        expect(info[1][2]).toEqual({ code: 1001, reason: 'server stopping' });
        expect(lines).toContainEqual([
            'trace',
            'frame received',
            {
                chat: 'c',
                event: 'message.created',
                seq: 3,
                type: 'chat.event',
                workspace: undefined,
            },
        ]);
        expect(JSON.stringify(lines)).not.toMatch(
            /private words|secret-ticket/,
        );
    });

    it('keeps a default for an option given as undefined', async ({
        expect,
    }) => {
        const opened: string[] = [];
        vi.stubGlobal(
            'WebSocket',
            class extends FakeSocket {
                constructor(url: string) {
                    super(url);
                    opened.push(url);
                }
            },
        );
        try {
            const client = new RealtimeClient({
                createSocket: undefined,
                getTicket: () => Promise.resolve('t'),
                onFrame: () => undefined,
                socketURL: (ticket) => `wss://api/realtime?ticket=${ticket}`,
            });
            client.start();
            await vi.advanceTimersByTimeAsync(0);
            expect(opened).toEqual(['wss://api/realtime?ticket=t']);
            client.stop();
        } finally {
            vi.unstubAllGlobals();
        }
    });

    it('retries when the socket cannot be created', async ({ expect }) => {
        let fail = true;
        const statuses: RealtimeStatus[] = [];
        const sockets: FakeSocket[] = [];
        const client = new RealtimeClient({
            createSocket: (url) => {
                if (fail) throw new Error('refused');
                const socket = new FakeSocket(url);
                sockets.push(socket);
                return socket;
            },
            getTicket: () => Promise.resolve('t'),
            onFrame: () => undefined,
            onStatus: (status) => statuses.push(status),
            random: () => 0,
            socketURL: (ticket) => `wss://api/realtime?ticket=${ticket}`,
        });
        client.start();
        await vi.advanceTimersByTimeAsync(0);
        expect(statuses).toEqual(['connecting', 'reconnecting']);
        fail = false;
        await vi.advanceTimersByTimeAsync(1000);
        expect(sockets).toHaveLength(1);
        client.stop();
    });

    it('stops for good', async ({ expect }) => {
        const { client, open, sockets, statuses } = setup();
        client.start();
        const socket = await open();
        client.stop();
        expect(socket.closed).toBe(1000);
        socket.serverClose(1000);
        await vi.advanceTimersByTimeAsync(60_000);
        expect(sockets).toHaveLength(1);
        expect(statuses.at(-1)).toBe('idle');
    });
});

/** The id of the nth change: later ones sort after. */
const id = (n: number) =>
    `019b0000-0000-7000-8000-${n.toString(16).padStart(12, '0')}`;
const change = (n: number): IRealtimeFrame => ({
    id: id(n),
    type: 'project.event',
});
const ready = (n: number): IRealtimeFrame => ({
    data: { last_event_id: id(n), replayed: 0 },
    type: 'realtime.ready',
});
const gap: IRealtimeFrame = {
    data: { last_event_id: id(1) },
    type: 'realtime.gap',
};
const askedFrom = (socket: FakeSocket) =>
    new URL(socket.url).searchParams.get('last_event_id');

// Fake timers are global: these tests run one after the other.
describe('@busypeople/lib/realtime/client catch-up', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    /** Connected once with the cursor 10, then cut: waiting to reconnect. */
    const cut = async (cursor = new RealtimeCursor()) => {
        const env = setup(undefined, cursor);
        env.client.start();
        const socket = await env.open();
        socket.receive(ready(10));
        socket.serverClose(1006);
        env.connections.length = 0;
        const reopen = async (wait = 1_000) => {
            await vi.advanceTimersByTimeAsync(wait);
            return env.open();
        };
        return { ...env, cursor, reopen };
    };

    it('connects first without a cursor, then follows the changes', async ({
        expect,
    }) => {
        const cursor = new RealtimeCursor();
        const { client, connections, frames, open } = setup(undefined, cursor);
        client.start();
        const socket = await open();
        expect(askedFrom(socket)).toBeNull();
        expect(connections).toEqual([{ missed: false, reconnected: false }]);
        socket.receive(ready(10));
        expect(cursor.value).toBe(id(10));
        socket.receive(change(12));
        socket.receive(change(11));
        socket.receive({ type: 'presence' });
        // Never backwards.
        expect(cursor.value).toBe(id(12));
        expect(frames).toHaveLength(3);
        expect(connections).toHaveLength(1);
    });

    it('hands the missed changes over at once, before saying it', async ({
        expect,
    }) => {
        const { connections, cursor, frames, reopen } = await cut();
        const socket = await reopen();
        expect(askedFrom(socket)).toBe(id(10));
        // One already handled, sent again.
        socket.receive(change(9));
        socket.receive(change(11));
        expect(frames).toEqual([]);
        expect(connections).toEqual([]);
        expect(cursor.value).toBe(id(10));
        socket.receive(ready(20));
        expect(frames).toEqual([change(9), change(11)]);
        expect(connections).toEqual([{ missed: false, reconnected: true }]);
        expect(cursor.value).toBe(id(20));
        // Live again.
        socket.receive(change(21));
        expect(frames).toHaveLength(3);
        expect(cursor.value).toBe(id(21));
    });

    it('says changes were missed after a gap', async ({ expect }) => {
        const { connections, cursor, reopen } = await cut();
        const socket = await reopen();
        socket.receive(gap);
        // Older than the cursor, which was not one of this server's.
        socket.receive(ready(5));
        expect(connections).toEqual([{ missed: true, reconnected: true }]);
        expect(cursor.value).toBe(id(5));
        // Once only.
        socket.serverClose(1006);
        (await reopen()).receive(ready(6));
        expect(connections[1]).toEqual({ missed: false, reconnected: true });
    });

    it('tries a failed catch-up again, further and further apart', async ({
        expect,
    }) => {
        const { connections, frames, reopen, sockets } = await cut();
        const first = await reopen();
        first.receive(change(11));
        first.serverClose(1011);
        expect(frames).toEqual([]);
        await vi.advanceTimersByTimeAsync(1_999);
        expect(sockets).toHaveLength(2);
        const second = await reopen(1);
        expect(askedFrom(second)).toBe(id(10));
        second.receive(change(11));
        second.receive(ready(20));
        expect(frames).toEqual([change(11)]);
        expect(connections).toEqual([{ missed: false, reconnected: true }]);
        // Caught up: the next cut starts from the shortest delay.
        second.serverClose(1006);
        await vi.advanceTimersByTimeAsync(1_000);
        expect(sockets).toHaveLength(4);
    });

    it('drops a cursor the server keeps refusing', async ({ expect }) => {
        const { connections, cursor, reopen, sockets } = await cut();
        for (const wait of [1_000, 2_000, 4_000]) {
            await vi.advanceTimersByTimeAsync(wait);
            expect(askedFrom(sockets.at(-1)!)).toBe(id(10));
            sockets.at(-1)!.serverClose(1006);
        }
        expect(cursor.value).toBeNull();
        const socket = await reopen(8_000);
        expect(askedFrom(socket)).toBeNull();
        expect(connections).toEqual([{ missed: true, reconnected: true }]);
    });

    it('misses changes on each reconnect to an older server', async ({
        expect,
    }) => {
        const { client, connections, open } = setup();
        client.start();
        (await open()).serverClose(1006);
        await vi.advanceTimersByTimeAsync(1_000);
        (await open()).serverClose(1006);
        await vi.advanceTimersByTimeAsync(1_000);
        await open();
        expect(connections).toEqual([
            { missed: false, reconnected: false },
            { missed: true, reconnected: true },
            { missed: true, reconnected: true },
        ]);
    });

    it('gives up waiting for a server gone back to an older one', async ({
        expect,
    }) => {
        const { connections, cursor, frames, reopen } = await cut();
        const socket = await reopen();
        socket.receive({ type: 'chat.event' });
        await vi.advanceTimersByTimeAsync(19_999);
        expect(connections).toEqual([]);
        await vi.advanceTimersByTimeAsync(1);
        expect(frames).toEqual([{ type: 'chat.event' }]);
        expect(connections).toEqual([{ missed: true, reconnected: true }]);
        expect(cursor.value).toBeNull();
        socket.receive({ type: 'chat.event' });
        expect(frames).toHaveLength(2);
    });

    it('goes on from the same cursor with a new client', async ({ expect }) => {
        const { client, cursor } = await cut();
        client.stop();
        const next = setup(undefined, cursor);
        next.client.start();
        const socket = await next.open();
        expect(askedFrom(socket)).toBe(id(10));
        socket.receive(change(11));
        socket.receive(ready(20));
        expect(next.frames).toEqual([change(11)]);
        expect(next.connections).toEqual([
            { missed: false, reconnected: true },
        ]);
    });

    it('goes past a frame a listener fails on', async ({ expect }) => {
        const cursor = new RealtimeCursor();
        cursor.reset(id(10));
        const handled: unknown[] = [];
        const socket = new FakeSocket('wss://api');
        const connected = vi.fn();
        const client = new RealtimeClient({
            createSocket: () => socket,
            cursor,
            getTicket: () => Promise.resolve('t'),
            onConnected: connected,
            onFrame: (frame) => {
                handled.push(frame.id);
                if (frame.id === id(11)) throw new Error('broken');
            },
            socketURL: () => 'wss://api',
        });
        client.start();
        await vi.advanceTimersByTimeAsync(0);
        socket.onopen?.({});
        socket.receive(change(11));
        socket.receive(change(12));
        socket.receive(ready(20));
        expect(handled).toEqual([id(11), id(12)]);
        expect(connected).toHaveBeenCalledOnce();
        client.stop();
    });

    it('stops handing over once stopped by a listener', async ({ expect }) => {
        const cursor = new RealtimeCursor();
        cursor.reset(id(10));
        const handled: unknown[] = [];
        const socket = new FakeSocket('wss://api');
        const connected = vi.fn();
        const client = new RealtimeClient({
            createSocket: () => socket,
            cursor,
            getTicket: () => Promise.resolve('t'),
            onConnected: connected,
            onFrame: (frame) => {
                handled.push(frame.id);
                client.stop();
            },
            socketURL: () => 'wss://api',
        });
        client.start();
        await vi.advanceTimersByTimeAsync(0);
        socket.onopen?.({});
        socket.receive(change(11));
        socket.receive(change(12));
        socket.receive(ready(20));
        expect(handled).toEqual([id(11)]);
        expect(connected).not.toHaveBeenCalled();
        expect(cursor.value).toBe(id(10));
    });

    it('waits for a stored cursor', async ({ expect }) => {
        const cursor = new RealtimeCursor('key', {
            load: () =>
                new Promise((resolve) => {
                    setTimeout(() => resolve(id(7)), 50);
                }),
            save: () => undefined,
        });
        const { client, connections, open, sockets } = setup(undefined, cursor);
        client.start();
        await vi.advanceTimersByTimeAsync(49);
        expect(sockets).toHaveLength(0);
        await vi.advanceTimersByTimeAsync(1);
        const socket = await open();
        expect(askedFrom(socket)).toBe(id(7));
        socket.receive(ready(20));
        expect(connections).toEqual([{ missed: false, reconnected: false }]);
    });
});

describe.concurrent('realtimeSocketURL()', () => {
    it.concurrent('swaps the scheme and adds the ticket', ({ expect }) => {
        expect(realtimeSocketURL('https://api.example.com/', 'a b')).toBe(
            'wss://api.example.com/realtime?ticket=a+b',
        );
        expect(realtimeSocketURL('http://localhost:8080/v1', 't')).toBe(
            'ws://localhost:8080/v1/realtime?ticket=t',
        );
    });

    it.concurrent('adds the cursor to catch up from', ({ expect }) => {
        expect(realtimeSocketURL('https://api.example.com', 't', 'id')).toBe(
            'wss://api.example.com/realtime?ticket=t&last_event_id=id',
        );
    });
});
