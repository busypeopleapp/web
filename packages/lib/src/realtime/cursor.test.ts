import {
    type IRealtimeCursorStore,
    RealtimeCursor,
} from '@busypeople/lib/realtime/cursor';

import { describe, it, vi } from 'vitest';

const A = '019b0000-0000-7000-8000-00000000000a';
const B = '019b0000-0000-7000-8000-00000000000b';

const storing = (load: IRealtimeCursorStore['load']) => ({
    load: vi.fn(load),
    save: vi.fn<IRealtimeCursorStore['save']>(),
});

describe.concurrent('@busypeople/lib/realtime/cursor', () => {
    it.concurrent('only moves forward, and keeps each move', ({ expect }) => {
        const store = storing(() => null);
        const cursor = new RealtimeCursor('key', store);
        cursor.advance(B);
        cursor.advance(A);
        cursor.advance(B);
        expect(cursor.value).toBe(B);
        expect(store.save.mock.calls).toEqual([['key', B]]);
    });

    it.concurrent('goes back only when reset', ({ expect }) => {
        const cursor = new RealtimeCursor();
        cursor.advance(B);
        cursor.reset(A);
        expect(cursor.value).toBe(A);
    });

    it.concurrent('ignores what is not the id of a change', ({ expect }) => {
        const cursor = new RealtimeCursor();
        // Nothing, no UUID, a UUIDv4, upper case (out of order).
        for (const id of [
            undefined,
            '',
            'nope',
            '019b0000-0000-4000-8000-00000000000a',
            A.toUpperCase(),
        ]) {
            cursor.advance(id);
            cursor.reset(id);
        }
        expect(cursor.value).toBeNull();
    });

    it.concurrent('is lost once dropped', ({ expect }) => {
        const store = storing(() => A);
        const cursor = new RealtimeCursor('key', store);
        cursor.load();
        cursor.drop();
        expect(cursor.value).toBeNull();
        expect(cursor.lost).toBe(true);
        expect(store.save).toHaveBeenLastCalledWith('key', null);
    });

    it.concurrent('reads the store once', ({ expect }) => {
        const store = storing(() => A);
        const cursor = new RealtimeCursor('key', store);
        expect(cursor.load()).toBeUndefined();
        cursor.load();
        expect(store.load.mock.calls).toEqual([['key']]);
        expect(cursor.value).toBe(A);
    });

    it.concurrent('does without a store that fails', async ({ expect }) => {
        const throws = new RealtimeCursor(
            '',
            storing(() => {
                throw new Error('locked');
            }),
        );
        expect(throws.load()).toBeUndefined();
        const rejects = new RealtimeCursor(
            '',
            storing(() => Promise.reject(new Error('locked'))),
        );
        await rejects.load();
        const bad = new RealtimeCursor(
            '',
            storing(() => 'not a cursor'),
        );
        bad.load();
        expect([throws.value, rejects.value, bad.value]).toEqual([
            null,
            null,
            null,
        ]);
    });
});
