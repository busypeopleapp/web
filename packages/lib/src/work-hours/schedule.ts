import type { WorkspacesWorkHoursOutput } from '@busypeople/server/client/api';

import { DateTime } from 'luxon';

/** The schedule's keys, Monday first: index + 1 is Luxon's weekday. */
export const WEEKDAYS = [
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday',
    'saturday',
    'sunday',
] as const;

/** What the workspace can refuse outside working hours. */
export type WorkRestriction = keyof WorkspacesWorkHoursOutput['restrictions'];

/** An instant span, start included and end excluded. */
export interface ISpan {
    end: DateTime;
    start: DateTime;
}

const WEEKDAY_RANGE = [{ end: '20:00', start: '08:00' }];

/**
 * The hours until they are read: the server's default schedule (Monday to
 * Friday, 08:00 to 20:00) and no restriction.
 */
export const DEFAULT_WORK_HOURS: WorkspacesWorkHoursOutput = {
    exempt: [],
    restrictions: { calendar: false, calls: false, chat: false },
    schedule: {
        friday: WEEKDAY_RANGE,
        monday: WEEKDAY_RANGE,
        saturday: [],
        sunday: [],
        thursday: WEEKDAY_RANGE,
        tuesday: WEEKDAY_RANGE,
        wednesday: WEEKDAY_RANGE,
    },
    time_zone: 'UTC',
};

/** Minutes since midnight of an `HH:MM` time (`24:00`: 1440). */
export function minutesOf(time: string): number {
    const [hours, minutes] = time.split(':').map(Number);
    return (hours ?? 0) * 60 + (minutes ?? 0);
}

/**
 * The working ranges of a week day, in minutes since midnight, sorted.
 *
 * @param weekday - 1 (Monday) to 7 (Sunday).
 */
export function rangesOf(
    hours: WorkspacesWorkHoursOutput,
    weekday: number,
): Array<[number, number]> {
    const key = WEEKDAYS[weekday - 1];
    return (key ? (hours.schedule[key] ?? []) : [])
        .map((r): [number, number] => [minutesOf(r.start), minutesOf(r.end)])
        .filter(([start, end]) => end > start)
        .sort((a, b) => a[0] - b[0]);
}

/** A local day's minute, as an instant in the hours' time zone. */
function at(day: DateTime, minutes: number): DateTime {
    return DateTime.fromObject(
        {
            day: day.day,
            hour: Math.floor(minutes / 60),
            minute: minutes % 60,
            month: day.month,
            year: day.year,
        },
        { zone: day.zone },
    );
}

/**
 * The working spans of the local days around an instant, from the day before
 * to `days` days after, as instants.
 */
function workingSpans(
    hours: WorkspacesWorkHoursOutput,
    from: DateTime,
    days: number,
): ISpan[] {
    const first = from.setZone(hours.time_zone).startOf('day').minus({
        days: 1,
    });
    const spans: ISpan[] = [];
    for (let i = 0; i <= days + 1; i++) {
        const day = first.plus({ days: i });
        for (const [start, end] of rangesOf(hours, day.weekday)) {
            spans.push({
                // 24:00 is the next midnight, whatever the day's length.
                end:
                    end >= 1440
                        ? day.plus({ days: 1 }).startOf('day')
                        : at(day, end),
                start: at(day, start),
            });
        }
    }
    return spans;
}

/** Whether an instant is inside the working hours. */
export function isWorkingAt(
    hours: WorkspacesWorkHoursOutput,
    instant: DateTime,
): boolean {
    const local = instant.setZone(hours.time_zone);
    const minute = local.hour * 60 + local.minute;
    return rangesOf(hours, local.weekday).some(
        ([start, end]) => start <= minute && minute < end,
    );
}

/**
 * The next instant the working state changes (a range starts or ends), within
 * a week and a day, or null when it never does (every hour worked, or none).
 */
export function nextChange(
    hours: WorkspacesWorkHoursOutput,
    instant: DateTime,
): DateTime | null {
    const working = isWorkingAt(hours, instant);
    const boundaries = workingSpans(hours, instant, 8)
        .flatMap((s) => [s.start, s.end])
        .filter((b) => b > instant)
        .sort((a, b) => a.toMillis() - b.toMillis());
    return (
        boundaries
            .find((b) => isWorkingAt(hours, b) !== working)
            ?.setZone(instant.zone) ?? null
    );
}

/** Whether a restriction applies to a user: on, and the user not exempt. */
export function restricts(
    hours: WorkspacesWorkHoursOutput,
    restriction: WorkRestriction,
    userId: string | undefined,
): boolean {
    return (
        hours.restrictions[restriction] &&
        !(userId !== undefined && hours.exempt.includes(userId))
    );
}

/**
 * Whether the calendar restriction lets an event through: all-day events and
 * those over several local days always pass; a timed event must lie inside
 * one working range of its day, read in the hours' time zone. For a
 * repeating event, give the first occurrence.
 */
export function eventFits(
    hours: WorkspacesWorkHoursOutput,
    start: DateTime,
    end: DateTime,
    allDay: boolean,
): boolean {
    if (allDay) return true;
    const from = start.setZone(hours.time_zone);
    const to = end.setZone(hours.time_zone);
    const midnight = from.startOf('day').plus({ days: 1 });
    let endMinute: number;
    if (to.hasSame(from, 'day')) {
        endMinute = to.hour * 60 + to.minute;
    } else if (+to === +midnight) {
        endMinute = 1440;
    } else {
        // Over several local days: not checked.
        return true;
    }
    const startMinute = from.hour * 60 + from.minute;
    return rangesOf(hours, from.weekday).some(
        ([rangeStart, rangeEnd]) =>
            rangeStart <= startMinute && endMinute <= rangeEnd,
    );
}

/**
 * The spans of a day outside working hours, for shading a calendar: the day
 * is read in its own (viewer's) zone, the hours in theirs.
 *
 * @param day - Any instant of the day, in the viewer's zone.
 */
export function offHoursOf(
    hours: WorkspacesWorkHoursOutput,
    day: DateTime,
): ISpan[] {
    const dayStart = day.startOf('day');
    const dayEnd = dayStart.plus({ days: 1 });
    const working = workingSpans(hours, dayStart, 1)
        .map((s) => ({
            end: DateTime.min(s.end, dayEnd),
            start: DateTime.max(s.start, dayStart),
        }))
        .filter((s) => s.end > s.start)
        .sort((a, b) => a.start.toMillis() - b.start.toMillis());

    const off: ISpan[] = [];
    let cursor = dayStart;
    for (const span of working) {
        if (span.start > cursor) {
            off.push({ end: span.start, start: cursor });
        }
        if (span.end > cursor) cursor = span.end;
    }
    if (cursor < dayEnd) off.push({ end: dayEnd, start: cursor });
    return off.map((s) => ({
        end: s.end.setZone(day.zone),
        start: s.start.setZone(day.zone),
    }));
}

/**
 * The part of the day worked on any of these days, in their (viewer's)
 * zone, as minutes from midnight: from the earliest start to the latest
 * end. Null when none of them is worked.
 *
 * @param days - Days at their midnight, in the viewer's zone.
 */
export function workedSpanOf(
    hours: WorkspacesWorkHoursOutput,
    days: DateTime[],
): { end: number; start: number } | null {
    let start = Number.POSITIVE_INFINITY;
    let end = Number.NEGATIVE_INFINITY;
    for (const day of days) {
        const dayStart = day.startOf('day');
        // The worked spans: what the off hours leave of the day.
        let cursor = 0;
        for (const off of offHoursOf(hours, dayStart)) {
            const from = off.start.diff(dayStart, 'minutes').minutes;
            if (from > cursor) {
                start = Math.min(start, cursor);
                end = Math.max(end, from);
            }
            cursor = off.end.diff(dayStart, 'minutes').minutes;
        }
        if (cursor < 1440) {
            start = Math.min(start, cursor);
            end = Math.max(end, 1440);
        }
    }
    return start < end ? { end, start } : null;
}
