import { dayOf, isDay, isTime } from '@busypeople/lib/time/days';

import { describe, expect, it } from 'vitest';

describe('days and times', () => {
    it('checks days and times', () => {
        expect(isDay('2026-12-01')).toBe(true);
        expect(isDay('2026-12-1')).toBe(false);
        expect(isTime('09:30')).toBe(true);
        expect(isTime('24:00')).toBe(false);
    });

    it('reads the day of a date-time as written', () => {
        expect(dayOf('2026-11-29T00:00:00+01:00')).toBe('2026-11-29');
        expect(dayOf(null)).toBeNull();
        expect(dayOf('soon')).toBeNull();
    });
});
