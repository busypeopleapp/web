import { compareStarts } from '@busypeople/lib/calendars/order';

import { describe, expect, it } from 'vitest';

describe('compareStarts', () => {
    it('orders by time, whatever the UTC offsets', () => {
        const single = { start: '2026-12-15T08:45:00Z' };
        const recurring = { start: '2026-12-15T09:30:00+01:00' };
        const later = { start: '2026-12-15T10:00:00Z' };
        expect([single, later, recurring].sort(compareStarts)).toEqual([
            recurring,
            single,
            later,
        ]);
    });

    it('keeps the order of events starting together', () => {
        const a = { id: 'a', start: '2026-12-15T09:00:00Z' };
        const b = { id: 'b', start: '2026-12-15T10:00:00+01:00' };
        expect([a, b].sort(compareStarts)).toEqual([a, b]);
        expect([b, a].sort(compareStarts)).toEqual([b, a]);
    });
});
