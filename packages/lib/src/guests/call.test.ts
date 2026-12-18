import { guestCallWait } from '@busypeople/lib/guests/call';

import { describe, it } from 'vitest';

describe.concurrent('@busypeople/lib/guests/call', () => {
    it.concurrent('reads the call again when it may change', ({ expect }) => {
        const now = Date.parse('2026-12-17T09:00:00Z');
        const early = (opens_at: null | string) =>
            guestCallWait({ call: null, opens_at, state: 'early' }, now);
        // As it opens, or each minute until it's near.
        expect(early('2026-12-17T09:00:20Z')).toBe(21_000);
        expect(early('2026-12-18T09:00:00Z')).toBe(60_000);
        expect(early(null)).toBe(60_000);
        // Their clock is ahead: not at once, again and again.
        expect(early('2026-12-17T08:00:00Z')).toBe(1_000);
        const at = { call: null, opens_at: null };
        expect(guestCallWait({ ...at, state: 'waiting' }, now)).toBe(5_000);
        expect(guestCallWait({ ...at, state: 'open' }, now)).toBe(15_000);
    });
});
