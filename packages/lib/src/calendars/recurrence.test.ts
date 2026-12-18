import {
    buildRecurrence,
    nthWeekday,
    parseRecurrence,
    presetRecurrence,
    recurrencePreset,
} from '@busypeople/lib/calendars/recurrence';

import { DateTime } from 'luxon';
import { describe, it } from 'vitest';

const zone = 'Europe/Paris';
// Tuesday 10 November 2026, the 2nd Tuesday.
const start = DateTime.fromISO('2026-11-10T09:00', { zone });

describe.concurrent('@busypeople/lib/calendars/recurrence', () => {
    it.concurrent('builds the presets', ({ expect }) => {
        expect(presetRecurrence('none', start)).toBe('');
        expect(presetRecurrence('daily', start)).toBe('FREQ=DAILY');
        expect(presetRecurrence('weekly', start)).toBe('FREQ=WEEKLY;BYDAY=TU');
        expect(presetRecurrence('weekdays', start)).toBe(
            'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR',
        );
        expect(presetRecurrence('monthly', start)).toBe(
            'FREQ=MONTHLY;BYMONTHDAY=10',
        );
        expect(presetRecurrence('monthly-weekday', start)).toBe(
            'FREQ=MONTHLY;BYDAY=2TU',
        );
        expect(presetRecurrence('yearly', start)).toBe('FREQ=YEARLY');
        expect(recurrencePreset('FREQ=WEEKLY;BYDAY=TU', start)).toBe('weekly');
        expect(recurrencePreset('FREQ=DAILY;COUNT=3', start)).toBeNull();
    });

    it.concurrent('counts the last weekday of a month', ({ expect }) => {
        expect(nthWeekday(DateTime.fromISO('2026-11-24'))).toBe(-1);
        expect(nthWeekday(DateTime.fromISO('2026-11-17'))).toBe(3);
    });

    it.concurrent('builds intervals and ends', ({ expect }) => {
        expect(
            buildRecurrence(
                {
                    end: { count: 10, kind: 'count' },
                    freq: 'WEEKLY',
                    interval: 2,
                    weekdays: ['WE', 'MO'],
                },
                start,
            ),
        ).toBe('FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE;COUNT=10');
        // Through the end of 1 June 2027 in Paris (summer time).
        expect(
            buildRecurrence(
                {
                    end: { date: '2027-06-01', kind: 'until' },
                    freq: 'DAILY',
                    interval: 1,
                },
                start,
            ),
        ).toBe('FREQ=DAILY;UNTIL=20270601T215959Z');
    });

    it.concurrent('reads rules back, round trip', ({ expect }) => {
        for (const rrule of [
            'FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE;COUNT=10',
            'FREQ=MONTHLY;BYDAY=2TU',
            'FREQ=MONTHLY;BYMONTHDAY=10',
            'FREQ=DAILY;UNTIL=20270601T215959Z',
        ]) {
            const rule = parseRecurrence(rrule, zone)!;
            expect(buildRecurrence(rule, start)).toBe(rrule);
        }
        expect(
            parseRecurrence('FREQ=MONTHLY;UNTIL=20270601T000000Z', zone)?.end,
        ).toEqual({
            date: '2027-06-01',
            kind: 'until',
        });
    });

    it.concurrent('leaves other rules alone', ({ expect }) => {
        expect(parseRecurrence('FREQ=HOURLY')).toBeNull();
        expect(parseRecurrence('FREQ=YEARLY;BYMONTH=3')).toBeNull();
        expect(parseRecurrence('FREQ=DAILY;BYDAY=MO')).toBeNull();
        expect(parseRecurrence('nonsense')).toBeNull();
    });
});
