import {
    rescheduled,
    selectionOf,
    selectionOnDay,
} from '@busypeople/lib/calendars/selection';

import { DateTime } from 'luxon';
import { describe, it } from 'vitest';

const t = (iso: string) => DateTime.fromISO(iso, { zone: 'utc' });
const hhmm = (r: { end: DateTime; start: DateTime }) => [
    r.start.toFormat('dd HH:mm'),
    r.end.toFormat('dd HH:mm'),
];

describe.concurrent('@busypeople/lib/calendars/selection', () => {
    it.concurrent('selects within a day, either way', ({ expect }) => {
        const down = selectionOf(
            { day: 1, minute: 600 },
            { day: 1, minute: 660 },
            15,
            7,
        );
        expect(down).toEqual({
            end: { day: 1, minute: 675 },
            start: { day: 1, minute: 600 },
        });
        expect(
            selectionOf(
                { day: 1, minute: 660 },
                { day: 1, minute: 600 },
                15,
                7,
            ),
        ).toEqual(down);
    });

    it.concurrent('selects over several days', ({ expect }) => {
        // Monday 22:00 to Wednesday 08:45 (the last slot in).
        const s = selectionOf(
            { day: 2, minute: 8 * 60 + 30 },
            { day: 0, minute: 22 * 60 },
            15,
            7,
        );
        expect(s).toEqual({
            end: { day: 2, minute: 8 * 60 + 45 },
            start: { day: 0, minute: 22 * 60 },
        });
        expect(selectionOnDay(s, 0)).toEqual({ end: 1440, start: 1320 });
        expect(selectionOnDay(s, 1)).toEqual({ end: 1440, start: 0 });
        expect(selectionOnDay(s, 2)).toEqual({ end: 525, start: 0 });
        expect(selectionOnDay(s, 3)).toBeNull();
    });

    it.concurrent('ends at midnight on the last day shown', ({ expect }) => {
        const s = selectionOf(
            { day: 6, minute: 23 * 60 },
            { day: 6, minute: 23 * 60 + 45 },
            15,
            7,
        );
        expect(s.end).toEqual({ day: 6, minute: 1440 });
        expect(selectionOnDay(s, 6)).toEqual({ end: 1440, start: 1380 });
    });

    it.concurrent('moves an event whole, over days too', ({ expect }) => {
        const r = rescheduled(
            t('2026-11-23T10:00'),
            t('2026-11-23T11:30'),
            'move',
            45,
            2,
            15,
        );
        expect(hhmm(r)).toEqual(['25 10:45', '25 12:15']);
    });

    it.concurrent('moves its start or end, kept a step long', ({ expect }) => {
        const start = t('2026-11-23T10:00');
        const end = t('2026-11-23T11:00');
        expect(hhmm(rescheduled(start, end, 'start', -30, 0, 15))).toEqual([
            '23 09:30',
            '23 11:00',
        ]);
        expect(hhmm(rescheduled(start, end, 'end', 60, 0, 15))).toEqual([
            '23 10:00',
            '23 12:00',
        ]);
        // Past the other end: stopped a step before it.
        expect(hhmm(rescheduled(start, end, 'start', 120, 0, 15))).toEqual([
            '23 10:45',
            '23 11:00',
        ]);
        expect(hhmm(rescheduled(start, end, 'end', -120, 0, 15))).toEqual([
            '23 10:00',
            '23 10:15',
        ]);
    });
});
