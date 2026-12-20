import { chosenStatus, PresenceStore } from '@busypeople/lib/realtime/presence';

import { describe, it } from 'vitest';

describe.concurrent('@busypeople/lib/realtime/presence', () => {
    it.concurrent('hands out each person once', ({ expect }) => {
        const store = new PresenceStore();
        expect(store.take(['a', 'b', 'a'])).toEqual(['a', 'b']);
        expect(store.take(['b', 'c'])).toEqual(['c']);
        store.untake(['c']);
        expect(store.take(['c'])).toEqual(['c']);
        store.invalidate();
        expect(store.take(['a'])).toEqual(['a']);
    });

    it.concurrent('records presences and notifies', ({ expect }) => {
        const store = new PresenceStore();
        let notified = 0;
        const unsubscribe = store.subscribe(() => notified++);
        const before = store.snapshot();
        store.set([{ status: 'online', user: 'a' }]);
        expect(store.get('a')?.status).toBe('online');
        expect(store.snapshot()).not.toBe(before);
        store.set([]);
        expect(notified).toBe(1);
        unsubscribe();
        store.set([{ status: 'away', user: 'a' }]);
        expect(notified).toBe(1);
        expect(store.get('a')?.status).toBe('away');
    });

    it.concurrent(
        'keeps auto from a frame and from REST, until a presence without it',
        ({ expect }) => {
            const store = new PresenceStore();
            // A `presence` frame's data.
            store.set([{ auto: true, status: 'away', user: 'a' }]);
            expect(store.get('a')?.auto).toBe(true);
            // Back: the next frame has no auto.
            store.set([{ last_seen: null, status: 'online', user: 'a' }]);
            expect(store.get('a')?.auto).toBeUndefined();
            // `GET /realtime/presence`'s list.
            store.set([
                { auto: true, status: 'away', user: 'a' },
                { status: 'away', user: 'b' },
            ]);
            expect(store.get('a')).toEqual({
                auto: true,
                status: 'away',
                user: 'a',
            });
            expect(store.get('b')?.auto).toBeUndefined();
            // Chosen away afterwards: no longer automatic.
            store.set([{ status: 'away', user: 'a' }]);
            expect(store.get('a')?.auto).toBeUndefined();
        },
    );

    it.concurrent(
        'keeps the chosen status under an automatic away',
        ({ expect }) => {
            expect(chosenStatus(undefined)).toBe('online');
            expect(chosenStatus({ status: 'online', user: 'a' })).toBe(
                'online',
            );
            expect(chosenStatus({ status: 'offline', user: 'a' })).toBe(
                'online',
            );
            expect(chosenStatus({ status: 'away', user: 'a' })).toBe('away');
            expect(chosenStatus({ status: 'dnd', user: 'a' })).toBe('dnd');
            expect(
                chosenStatus({ auto: true, status: 'away', user: 'a' }),
            ).toBe('online');
        },
    );
});
