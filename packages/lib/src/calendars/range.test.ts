import {
    midWeek,
    shiftAnchor,
    startOfWeek,
    viewRange,
    weekStart,
} from '@busypeople/lib/calendars/range';

import { DateTime } from 'luxon';
import { describe, it } from 'vitest';

const day = (iso: string) => DateTime.fromISO(iso, { zone: 'Europe/Paris' });

describe.concurrent('@busypeople/lib/calendars/range', () => {
    it.concurrent('starts weeks by locale', ({ expect }) => {
        expect(weekStart('fr_FR')).toBe(1);
        expect(weekStart('en_US')).toBe(7);
        expect(weekStart('en-GB')).toBe(1);
        expect(weekStart('xx')).toBe(1);
    });

    it.concurrent(
        'goes from a week to the month holding most of it',
        ({ expect }) => {
            // Monday 2026-11-30 to Sunday 2026-12-06: December.
            expect(midWeek(day('2026-11-30T00:00'), 1).month).toBe(12);
            expect(midWeek(day('2026-12-01T00:00'), 1).month).toBe(12);
            // Monday 2026-10-26 to Sunday 2026-11-01: October.
            expect(midWeek(day('2026-10-26T00:00'), 1).month).toBe(10);
            // Weeks starting on Sunday (US): 2026-11-29 to 2026-12-05 is
            // December, 2026-10-25 to 2026-10-31 October.
            expect(midWeek(day('2026-11-30T00:00'), 7).toISODate()).toBe(
                '2026-12-02',
            );
            expect(midWeek(day('2026-10-26T00:00'), 7).month).toBe(10);
        },
    );

    it.concurrent('finds the start of a week', ({ expect }) => {
        // 2026-11-27 is a Friday.
        expect(startOfWeek(day('2026-11-27T15:00'), 1).toISODate()).toBe(
            '2026-11-23',
        );
        expect(startOfWeek(day('2026-11-27T15:00'), 7).toISODate()).toBe(
            '2026-11-22',
        );
    });

    it.concurrent('covers a day, a week, a month', ({ expect }) => {
        const anchor = day('2026-11-27T15:00');
        const d = viewRange('day', anchor, 1);
        expect(d.days.map((x) => x.toISODate())).toEqual(['2026-11-27']);
        expect(d.to.toISODate()).toBe('2026-11-28');
        const w = viewRange('week', anchor, 1);
        expect(w.days).toHaveLength(7);
        expect(w.from.toISODate()).toBe('2026-11-23');
        // November 2026: from Mon 26 Oct to Sun 6 Dec, whole weeks.
        const m = viewRange('month', anchor, 1);
        expect(m.from.toISODate()).toBe('2026-10-26');
        expect(m.to.toISODate()).toBe('2026-12-07');
        expect(m.days.length % 7).toBe(0);
    });

    it.concurrent('keeps whole days across daylight saving', ({ expect }) => {
        // Paris leaves summer time on 25 October 2026.
        const w = viewRange('week', day('2026-10-25T12:00'), 1);
        expect(w.days.map((x) => x.hour)).toEqual([0, 0, 0, 0, 0, 0, 0]);
    });

    it.concurrent('moves by a view', ({ expect }) => {
        const anchor = day('2026-01-31T10:00');
        expect(shiftAnchor('month', anchor, 1).toISODate()).toBe('2026-02-28');
        expect(shiftAnchor('week', anchor, -1).toISODate()).toBe('2026-01-24');
        expect(shiftAnchor('day', anchor, 1).toISODate()).toBe('2026-02-01');
    });
});
