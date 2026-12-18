import {
    DEFAULT_WORK_HOURS,
    eventFits,
    isWorkingAt,
    minutesOf,
    nextChange,
    offHoursOf,
    rangesOf,
    restricts,
    workedSpanOf,
} from '@busypeople/lib/work-hours/schedule';
import type { WorkspacesWorkHoursOutput } from '@busypeople/server/client/api';

import { DateTime } from 'luxon';
import { describe, it } from 'vitest';

const PARIS = 'Europe/Paris';

const hours: WorkspacesWorkHoursOutput = {
    exempt: ['exempt-user'],
    restrictions: { calendar: true, calls: false, chat: true },
    schedule: {
        friday: [{ end: '18:00', start: '08:00' }],
        monday: [
            { end: '20:00', start: '14:00' },
            { end: '12:00', start: '08:00' },
        ],
        saturday: [],
        sunday: [{ end: '24:00', start: '22:00' }],
        thursday: [{ end: '18:00', start: '08:00' }],
        tuesday: [{ end: '18:00', start: '08:00' }],
        wednesday: [{ end: '12:00', start: '08:00' }],
    },
    time_zone: PARIS,
};

const paris = (iso: string) => DateTime.fromISO(iso, { zone: PARIS });

// 2026-11-23 is a Monday.
describe.concurrent('@busypeople/lib/work-hours/schedule', () => {
    it.concurrent('reads times and sorts ranges', ({ expect }) => {
        expect(minutesOf('08:30')).toBe(510);
        expect(minutesOf('24:00')).toBe(1440);
        expect(rangesOf(hours, 1)).toEqual([
            [480, 720],
            [840, 1200],
        ]);
        expect(rangesOf(hours, 6)).toEqual([]);
    });

    it.concurrent('includes the start and excludes the end', ({ expect }) => {
        expect(isWorkingAt(hours, paris('2026-11-23T07:59'))).toBe(false);
        expect(isWorkingAt(hours, paris('2026-11-23T08:00'))).toBe(true);
        expect(isWorkingAt(hours, paris('2026-11-23T11:59'))).toBe(true);
        expect(isWorkingAt(hours, paris('2026-11-23T12:00'))).toBe(false);
        expect(isWorkingAt(hours, paris('2026-11-23T14:00'))).toBe(true);
        expect(isWorkingAt(hours, paris('2026-11-29T23:59'))).toBe(true);
        expect(isWorkingAt(hours, paris('2026-11-28T10:00'))).toBe(false);
    });

    it.concurrent('reads the instant in the hours’ zone', ({ expect }) => {
        // 07:30 in UTC is 08:30 in Paris (winter).
        const utc = DateTime.fromISO('2026-11-23T07:30', { zone: 'UTC' });
        expect(isWorkingAt(hours, utc)).toBe(true);
    });

    it.concurrent('finds the next change', ({ expect }) => {
        expect(nextChange(hours, paris('2026-11-23T10:00'))?.toISO()).toBe(
            paris('2026-11-23T12:00').toISO(),
        );
        expect(nextChange(hours, paris('2026-11-23T12:30'))?.toISO()).toBe(
            paris('2026-11-23T14:00').toISO(),
        );
        // Saturday: Sunday 22:00, then the run to Monday 08:00.
        expect(nextChange(hours, paris('2026-11-28T10:00'))?.toISO()).toBe(
            paris('2026-11-29T22:00').toISO(),
        );
        expect(nextChange(hours, paris('2026-11-29T23:00'))?.toISO()).toBe(
            paris('2026-11-30T00:00').toISO(),
        );
    });

    it.concurrent('never changes without ranges', ({ expect }) => {
        const none = {
            ...hours,
            schedule: { ...DEFAULT_WORK_HOURS.schedule, ...emptyWeek() },
        };
        expect(nextChange(none, paris('2026-11-23T10:00'))).toBeNull();
    });

    it.concurrent('keeps local times across DST', ({ expect }) => {
        // 2026-03-29: Paris moves to summer time (UTC+2).
        const sunday = { ...hours, schedule: { sunday: everyDay() } };
        expect(isWorkingAt(sunday, paris('2026-03-29T08:00'))).toBe(true);
        const monday = paris('2026-03-30T08:00');
        expect(isWorkingAt(hours, monday)).toBe(true);
        expect(monday.toUTC().hour).toBe(6);
    });

    it.concurrent('applies restrictions but to exempt users', ({ expect }) => {
        expect(restricts(hours, 'chat', 'someone')).toBe(true);
        expect(restricts(hours, 'chat', 'exempt-user')).toBe(false);
        expect(restricts(hours, 'calls', 'someone')).toBe(false);
        expect(restricts(hours, 'chat', undefined)).toBe(true);
    });

    it.concurrent('checks events against one range', ({ expect }) => {
        const fits = (start: string, end: string, allDay = false) =>
            eventFits(hours, paris(start), paris(end), allDay);
        expect(fits('2026-11-23T09:00', '2026-11-23T10:00')).toBe(true);
        expect(fits('2026-11-23T08:00', '2026-11-23T12:00')).toBe(true);
        // Across the lunch break: two ranges, not one.
        expect(fits('2026-11-23T11:00', '2026-11-23T15:00')).toBe(false);
        expect(fits('2026-11-28T10:00', '2026-11-28T11:00')).toBe(false);
        // Until midnight (24:00).
        expect(fits('2026-11-29T22:00', '2026-11-30T00:00')).toBe(true);
        // All-day events and those over several days pass.
        expect(fits('2026-11-28T00:00', '2026-11-29T00:00', true)).toBe(true);
        expect(fits('2026-11-28T20:00', '2026-11-29T09:00')).toBe(true);
    });

    it.concurrent('shades the off hours of a day', ({ expect }) => {
        const spans = offHoursOf(hours, paris('2026-11-23T15:00')).map((s) => [
            s.start.toFormat('HH:mm'),
            s.end.toFormat('HH:mm'),
        ]);
        expect(spans).toEqual([
            ['00:00', '08:00'],
            ['12:00', '14:00'],
            ['20:00', '00:00'],
        ]);
    });

    it.concurrent('shades in the viewer’s zone', ({ expect }) => {
        // New York is 6 hours behind Paris in November.
        const day = DateTime.fromISO('2026-11-23T12:00', {
            zone: 'America/New_York',
        });
        const spans = offHoursOf(hours, day).map((s) => [
            s.start.toFormat('HH:mm'),
            s.end.toFormat('HH:mm'),
        ]);
        // Paris 08:00–12:00 and 14:00–20:00 are 02:00–06:00 and 08:00–14:00.
        expect(spans).toEqual([
            ['00:00', '02:00'],
            ['06:00', '08:00'],
            ['14:00', '00:00'],
        ]);
        // Sunday 22:00 to 24:00 in Paris is 16:00 to 18:00 in New York.
        const sunday = DateTime.fromISO('2026-11-29T12:00', {
            zone: 'America/New_York',
        });
        expect(
            offHoursOf(hours, sunday).map((s) => s.start.toFormat('HH:mm')),
        ).toEqual(['00:00', '18:00']);
    });
});

describe.concurrent('@busypeople/lib/work-hours/schedule span', () => {
    it.concurrent('spans the worked part of the days', ({ expect }) => {
        // Monday 08:00–12:00 and 14:00–20:00, Tuesday 08:00–18:00.
        const days = [paris('2026-11-23'), paris('2026-11-24')];
        expect(workedSpanOf(hours, days)).toEqual({ end: 1200, start: 480 });
        // Saturday: not worked.
        expect(workedSpanOf(hours, [paris('2026-11-28')])).toBeNull();
        // Sunday 22:00 until midnight.
        expect(workedSpanOf(hours, [paris('2026-11-29')])).toEqual({
            end: 1440,
            start: 1320,
        });
    });

    it.concurrent('reads the span in the viewer’s zone', ({ expect }) => {
        // Paris 08:00–20:00 on Monday is 02:00–14:00 in New York.
        const monday = DateTime.fromISO('2026-11-23', {
            zone: 'America/New_York',
        });
        expect(workedSpanOf(hours, [monday])).toEqual({
            end: 840,
            start: 120,
        });
    });
});

function emptyWeek() {
    return {
        friday: [],
        monday: [],
        thursday: [],
        tuesday: [],
        wednesday: [],
    };
}

function everyDay() {
    return [{ end: '24:00', start: '00:00' }];
}
