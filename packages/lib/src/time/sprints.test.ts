import {
    formatDay,
    parseDay,
    snapToWeekday,
    sprintAt,
    sprintDates,
    sprintEnded,
    sprintProgress,
    weekdayOf,
} from '@busypeople/lib/time/sprints';

import { describe, expect, it } from 'vitest';

// 2026-11-02 is a Monday.
const settings = { beginDate: '2026-11-02', lengthDays: 14 };

describe('sprintDates', () => {
    it('starts sprint 1 on the begin date', () => {
        const { end, start } = sprintDates(settings, 1);
        expect(formatDay(start)).toBe('2026-11-02');
        expect(formatDay(end)).toBe('2026-11-15');
    });

    it('shifts later sprints by the length', () => {
        const { end, start } = sprintDates(settings, 3);
        expect(formatDay(start)).toBe('2026-11-30');
        expect(formatDay(end)).toBe('2026-12-13');
    });
});

describe('sprintAt', () => {
    it.each([
        ['2026-11-02', 1],
        ['2026-11-15', 1],
        ['2026-11-16', 2],
        ['2026-12-13', 3],
        ['2026-11-01', 0],
        ['2026-10-19', 0],
        ['2026-10-18', -1],
    ])('puts %s in sprint %d', (day, n) => {
        expect(sprintAt(settings, parseDay(day))).toBe(n);
    });
});

describe('snapToWeekday', () => {
    it('keeps a day already on the weekday', () => {
        expect(formatDay(snapToWeekday(parseDay('2026-11-02'), 'monday'))).toBe(
            '2026-11-02',
        );
    });

    it('moves to the next matching day', () => {
        expect(formatDay(snapToWeekday(parseDay('2026-11-03'), 'monday'))).toBe(
            '2026-11-09',
        );
        expect(formatDay(snapToWeekday(parseDay('2026-11-02'), 'sunday'))).toBe(
            '2026-11-08',
        );
    });

    it('names the weekday of a day', () => {
        expect(weekdayOf(parseDay('2026-11-08'))).toBe('sunday');
    });
});

describe('sprintProgress', () => {
    it('counts the first day', () => {
        expect(
            sprintProgress('2026-11-02', 14, parseDay('2026-11-02')),
        ).toEqual({ elapsed: 1, ratio: 1 / 14 });
    });

    it('caps at the length past the end', () => {
        expect(
            sprintProgress('2026-11-02', 14, parseDay('2026-12-01')),
        ).toEqual({ elapsed: 14, ratio: 1 });
    });

    it('is zero before the start', () => {
        expect(
            sprintProgress('2026-11-02', 14, parseDay('2026-10-30')),
        ).toEqual({ elapsed: 0, ratio: 0 });
    });
});

describe('sprintEnded', () => {
    it('is over only after the last day', () => {
        expect(sprintEnded('2026-11-15', parseDay('2026-11-15'))).toBe(false);
        expect(sprintEnded('2026-11-15', parseDay('2026-11-16'))).toBe(true);
    });
});
