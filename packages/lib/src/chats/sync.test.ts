import {
    ChatEventsGoneError,
    type IChatEvent,
    type IChatEventsPage,
    ChatTimelineSync,
} from '@busypeople/lib/chats/sync';

import { describe, it } from 'vitest';

const ev = (seq: number, type = 'message.created'): IChatEvent => ({
    seq,
    type,
});

/** A sync whose fetches wait until `resolve` is called. */
function setup(from = 10) {
    const applied: (number | string)[] = [];
    const fetches: {
        after: number;
        reject: (e: unknown) => void;
        resolve: (p: IChatEventsPage) => void;
    }[] = [];
    // Plain counters: vi.fn() calls are cleared by concurrent tests.
    const calls = { error: 0, gone: 0 };
    const onGone = () => calls.gone++;
    const onError = () => calls.error++;
    const sync = new ChatTimelineSync({
        apply: (e) => applied.push(e.seq ?? e.type),
        fetchEvents: (after) =>
            new Promise((resolve, reject) =>
                fetches.push({ after, reject, resolve }),
            ),
        from,
        onError,
        onGone,
    });
    return { applied, calls, fetches, sync };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

describe.concurrent('@busypeople/lib/chats/sync', () => {
    it.concurrent('applies events that follow in order', ({ expect }) => {
        const { applied, fetches, sync } = setup();
        sync.push(ev(11));
        sync.push(ev(12));
        expect(applied).toEqual([11, 12]);
        expect(sync.seq).toBe(12);
        expect(fetches).toHaveLength(0);
    });

    it.concurrent('ignores events already applied', ({ expect }) => {
        const { applied, sync } = setup();
        sync.push(ev(9));
        sync.push(ev(10));
        sync.push(ev(11));
        sync.push(ev(11));
        expect(applied).toEqual([11]);
    });

    it.concurrent('applies events without a seq at once', ({ expect }) => {
        const { applied, sync } = setup();
        sync.push({ type: 'member.read' });
        // The socket sends read positions with a seq of 0: applied too.
        sync.push({ seq: 0, type: 'thread.read' });
        expect(applied).toEqual(['member.read', 0]);
        expect(sync.seq).toBe(10);
    });

    it.concurrent(
        'fetches a gap once, then applies the buffered events in order',
        async ({ expect }) => {
            const { applied, fetches, sync } = setup();
            sync.push(ev(13));
            sync.push(ev(15));
            sync.push(ev(14));
            expect(fetches.map((f) => f.after)).toEqual([10]);
            fetches[0].resolve({ list: [ev(11), ev(13)], more: false });
            await tick();
            // 12 is for someone else: it never comes, and isn't asked again.
            expect(applied).toEqual([11, 13, 14, 15]);
            expect(fetches).toHaveLength(1);
        },
    );

    it.concurrent('pages until more is false', async ({ expect }) => {
        const { applied, fetches, sync } = setup();
        const done = sync.catchUp();
        fetches[0].resolve({ list: [ev(12), ev(11)], more: true });
        await tick();
        expect(fetches[1].after).toBe(12);
        fetches[1].resolve({ list: [ev(13)], more: false });
        await done;
        expect(applied).toEqual([11, 12, 13]);
    });

    it.concurrent('shares a running catch-up', async ({ expect }) => {
        const { fetches, sync } = setup();
        const a = sync.catchUp();
        const b = sync.catchUp();
        expect(a).toBe(b);
        fetches[0].resolve({ list: [], more: false });
        await a;
        expect(fetches).toHaveLength(1);
    });

    it.concurrent(
        'calls onGone on 410 and drops the buffer',
        async ({ expect }) => {
            const { applied, calls, fetches, sync } = setup();
            sync.push(ev(20));
            fetches[0].reject(new ChatEventsGoneError());
            await tick();
            expect(calls.gone).toBe(1);
            sync.reset(30);
            sync.push(ev(31));
            expect(applied).toEqual([31]);
        },
    );

    it.concurrent(
        'keeps the buffer after a failure and retries',
        async ({ expect }) => {
            const { applied, calls, fetches, sync } = setup();
            sync.push(ev(12));
            fetches[0].reject(new Error('network'));
            await tick();
            expect(calls.error).toBe(1);
            // Next in line, but the buffer waits: a new catch-up runs.
            sync.push(ev(11));
            expect(fetches).toHaveLength(2);
            fetches[1].resolve({ list: [], more: false });
            await tick();
            expect(applied).toEqual([11, 12]);
        },
    );

    it.concurrent(
        'ignores a catch-up answered after reset',
        async ({ expect }) => {
            const { applied, fetches, sync } = setup();
            void sync.catchUp();
            sync.reset(50);
            fetches[0].resolve({ list: [ev(11)], more: false });
            await tick();
            expect(applied).toEqual([]);
            expect(sync.seq).toBe(50);
        },
    );
});
