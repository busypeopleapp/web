import { PresenceStore } from '@busypeople/lib/realtime/presence';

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
});
