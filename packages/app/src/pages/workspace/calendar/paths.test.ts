import {
    eventPath,
    parsePeriod,
    periodPath,
} from '@busypeople/app/pages/workspace/calendar/paths';

import { DateTime } from 'luxon';
import { describe, it } from 'vitest';

const day = DateTime.fromISO('2026-11-29'); // A Sunday, ISO week 48.

describe.concurrent('@busypeople/app/pages/workspace/calendar/paths', () => {
    it.concurrent('names days, weeks and months', ({ expect }) => {
        expect(periodPath('c', 'day', day, 1)).toBe(
            '/calendar/c/days/2026-11-29',
        );
        expect(periodPath('c', 'month', day, 1)).toBe(
            '/calendar/c/months/2026-11',
        );
        expect(periodPath('c', 'week', day, 1)).toBe(
            '/calendar/c/weeks/2026-48',
        );
        // Weeks from Sunday: that Sunday's week holds the Monday of week 49.
        expect(periodPath('c', 'week', day, 7)).toBe(
            '/calendar/c/weeks/2026-49',
        );
        // A week across years is named after its Monday's week-year.
        expect(periodPath('c', 'week', DateTime.fromISO('2027-01-01'), 1)).toBe(
            '/calendar/c/weeks/2026-53',
        );
        expect(eventPath('c', 'e', day)).toBe(
            '/calendar/c/events/e?at=2026-11-29',
        );
    });

    it.concurrent('reads them back', ({ expect }) => {
        const read = (unit: string, value: string) => {
            const p = parsePeriod(unit, value);
            return p && [p.view, p.date.toISODate()];
        };
        expect(read('days', '2026-11-29')).toEqual(['day', '2026-11-29']);
        expect(read('weeks', '2026-48')).toEqual(['week', '2026-11-23']);
        expect(read('months', '2026-11')).toEqual(['month', '2026-11-01']);
        // Round trip, from a Sunday-first week.
        const p = parsePeriod('weeks', '2026-49')!;
        expect(periodPath('c', 'week', p.date, 7)).toBe(
            '/calendar/c/weeks/2026-49',
        );
    });

    it.concurrent('refuses wrong ones', ({ expect }) => {
        expect(parsePeriod('days', '2026-02-30')).toBeNull();
        expect(parsePeriod('weeks', '2025-53')).toBeNull();
        expect(parsePeriod('months', '2026-13')).toBeNull();
        expect(parsePeriod('years', '2026')).toBeNull();
        expect(parsePeriod('days', undefined)).toBeNull();
    });
});
