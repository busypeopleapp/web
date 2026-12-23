import {
    allDayDates,
    allDaySpans,
    layoutDay,
    wholeDay,
} from '@busypeople/lib/calendars/layout';

import { DateTime } from 'luxon';
import { describe, it } from 'vitest';

const zone = 'Europe/Paris';
const days = (first: string, n: number) =>
    Array.from({ length: n }, (_, i) =>
        DateTime.fromISO(first, { zone }).plus({ days: i }),
    );
const allDay = (start: string, end: string) => ({
    all_day: true,
    end: `${end}T00:00:00Z`,
    start: `${start}T00:00:00Z`,
});
const timed = (start: string, end: string) => ({
    all_day: false,
    end,
    start,
});

describe.concurrent('@busypeople/lib/calendars/layout', () => {
    it.concurrent('reads all-day events as dates', ({ expect }) => {
        // In Paris, midnight UTC is 1 am: still the same date.
        expect(allDayDates(allDay('2026-11-27', '2026-11-28'))).toEqual({
            first: '2026-11-27',
            last: '2026-11-27',
        });
        expect(allDayDates(allDay('2026-11-27', '2026-11-30'))).toEqual({
            first: '2026-11-27',
            last: '2026-11-29',
        });
    });

    it.concurrent.for([
        // Midnight of January 13 in each zone, as a due date is saved.
        ['Europe/Paris', '2027-01-12T23:00:00Z'],
        ['Pacific/Kiritimati', '2027-01-12T10:00:00Z'],
        ['UTC', '2027-01-13T00:00:00Z'],
        ['America/New_York', '2027-01-13T05:00:00Z'],
    ])('puts a due date on its own day in %s', ([tz, due], { expect }) => {
        const times = wholeDay(due, tz);
        expect(times).toEqual({
            end: '2027-01-14T00:00:00.000Z',
            start: '2027-01-13T00:00:00.000Z',
        });
        expect(allDayDates({ all_day: true, ...times })).toEqual({
            first: '2027-01-13',
            last: '2027-01-13',
        });
        const month = Array.from({ length: 31 }, (_, i) =>
            DateTime.fromISO('2027-01-01', { zone: tz }).plus({ days: i }),
        );
        const [bar] = allDaySpans([{ all_day: true, ...times }], month);
        expect([bar.start, bar.span]).toEqual([12, 1]);
    });

    it.concurrent(
        'lays all-day bars in rows, within the days shown',
        ({ expect }) => {
            const week = days('2026-11-23', 7);
            const spans = allDaySpans(
                [
                    allDay('2026-11-22', '2026-11-23'), // the day before: out
                    allDay('2026-11-24', '2026-11-25'),
                    allDay('2026-11-20', '2026-11-26'), // from before
                    allDay('2026-11-28', '2026-12-02'), // to after
                ],
                week,
            );
            expect(spans).toHaveLength(3);
            const long = spans.find((s) => s.continues.before)!;
            expect([long.start, long.span, long.row]).toEqual([0, 3, 0]);
            const one = spans.find((s) => s.span === 1)!;
            expect([one.start, one.row]).toEqual([1, 1]);
            const after = spans.find((s) => s.continues.after)!;
            expect([after.start, after.span, after.row]).toEqual([5, 2, 0]);
        },
    );

    it.concurrent('puts overlapping events side by side', ({ expect }) => {
        const [day] = days('2026-11-27', 1);
        const blocks = layoutDay(
            [
                timed('2026-11-27T09:00:00+01:00', '2026-11-27T10:00:00+01:00'),
                timed('2026-11-27T09:30:00+01:00', '2026-11-27T11:00:00+01:00'),
                timed('2026-11-27T10:00:00+01:00', '2026-11-27T10:30:00+01:00'),
                timed('2026-11-27T14:00:00+01:00', '2026-11-27T15:00:00+01:00'),
            ],
            day,
        );
        expect(blocks.map((b) => [b.startMinute, b.column, b.columns])).toEqual(
            [
                [540, 0, 2],
                [570, 1, 2],
                [600, 0, 2],
                [840, 0, 1],
            ],
        );
    });

    it.concurrent('clips to the day, in its time zone', ({ expect }) => {
        const [day] = days('2026-11-27', 1);
        const [b] = layoutDay(
            // 22:00 UTC the day before is 23:00 in Paris; until 2:00.
            [timed('2026-11-26T22:00:00Z', '2026-11-27T01:00:00Z')],
            day,
        );
        expect([b.startMinute, b.endMinute]).toEqual([0, 120]);
        expect(layoutDay([allDay('2026-11-27', '2026-11-28')], day)).toEqual(
            [],
        );
    });
});
