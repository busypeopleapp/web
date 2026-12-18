import { isPastDue, overdueFrom } from '@busypeople/lib/time/due';
import { DateTime } from '@busypeople/lib/time/types';

import { describe, expect, it } from 'vitest';

describe('due dates', () => {
    const zone = 'Europe/Paris';
    const at = (iso: string) => DateTime.fromISO(iso, { zone });
    const due = '2026-11-30T00:00:00.000+01:00';

    it('are late once their day is over, not during it', () => {
        expect(isPastDue(due, at('2026-11-30T00:00:00'))).toBe(false);
        expect(isPastDue(due, at('2026-11-30T18:00:00'))).toBe(false);
        expect(isPastDue(due, at('2026-11-30T23:59:59'))).toBe(false);
        expect(isPastDue(due, at('2026-12-01T00:00:00'))).toBe(true);
        expect(isPastDue(null, at('2027-01-01T00:00:00'))).toBe(false);
    });

    it('count lateness from the midnight ending the day', () => {
        const from = overdueFrom(due, zone);
        expect(from.toISO()).toBe('2026-12-01T00:00:00.000+01:00');
    });
});
