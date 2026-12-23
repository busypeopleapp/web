import {
    DEFAULT_WORK_HOURS,
    minutesOf,
    WEEKDAYS,
} from '@busypeople/lib/work-hours/schedule';
import type {
    WorkspacesWorkHoursOutput,
    WorkspacesWorkRange,
} from '@busypeople/server/client/api';

/** The working ranges by week day, as the API takes them. */
export type WorkSchedule = WorkspacesWorkHoursOutput['schedule'];

/** The most working ranges of a day (the server's limit). */
const MAX_RANGES_PER_DAY = 6;

const DAY_MINUTES = 1440;
const TIME = /^\d{2}:\d{2}$/;

/** `HH:MM` of minutes since midnight (1440: `24:00`). */
function timeOf(minutes: number): string {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

/**
 * The end of a range as a time field gives it: midnight, `00:00` there, ends
 * the day, `24:00` for the server.
 */
export function endFromField(time: string): string {
    return time === '00:00' ? '24:00' : time;
}

/** The end of a range as a time field shows it (`24:00` isn't a time there). */
export function endToField(time: string): string {
    return time === '24:00' ? '00:00' : time;
}

/**
 * The ranges of a day that can't be saved, by index: without a start or an
 * end, ending before they start, or starting before an earlier one ends.
 */
export function faultyRanges(ranges: WorkspacesWorkRange[]): Set<number> {
    const faulty = new Set<number>();
    const sound = ranges
        .map((r, index) => ({
            end: TIME.test(r.end) ? minutesOf(r.end) : NaN,
            index,
            start: TIME.test(r.start) ? minutesOf(r.start) : NaN,
        }))
        .filter((r) => {
            if (r.end > r.start) return true;
            faulty.add(r.index);
            return false;
        })
        .sort((a, b) => a.start - b.start);
    let end = 0;
    for (const range of sound) {
        if (range.start < end) faulty.add(range.index);
        end = Math.max(end, range.end);
    }
    return faulty;
}

/** Whether the server takes this schedule. */
export function isValidSchedule(schedule: WorkSchedule): boolean {
    return WEEKDAYS.every((day) => {
        const ranges = schedule[day] ?? [];
        return (
            ranges.length <= MAX_RANGES_PER_DAY &&
            faultyRanges(ranges).size === 0
        );
    });
}

/** The schedule as saved: every day, its ranges in order. */
export function normalizeSchedule(schedule: WorkSchedule): WorkSchedule {
    return Object.fromEntries(
        WEEKDAYS.map((day) => [
            day,
            [...(schedule[day] ?? [])]
                .sort((a, b) => minutesOf(a.start) - minutesOf(b.start))
                .map(({ end, start }) => ({ end, start })),
        ]),
    );
}

/** Whether two schedules have the same hours. */
function sameSchedule(a: WorkSchedule, b: WorkSchedule): boolean {
    return (
        JSON.stringify(normalizeSchedule(a)) ===
        JSON.stringify(normalizeSchedule(b))
    );
}

/** Whether the hours are the ones of a workspace that never set them. */
export function isDefaultSchedule(schedule: WorkSchedule): boolean {
    return sameSchedule(schedule, DEFAULT_WORK_HOURS.schedule);
}

/**
 * The range to add to a day: two hours, an hour after its last one (a shorter
 * one near midnight), 08:00 to 20:00 on a day not worked. Null when the day
 * has no room left after its last range, or has all the ranges it can.
 */
export function nextRange(
    ranges: WorkspacesWorkRange[],
): null | WorkspacesWorkRange {
    if (ranges.length === 0) return { end: '20:00', start: '08:00' };
    if (ranges.length >= MAX_RANGES_PER_DAY) return null;
    const last = Math.max(
        ...ranges.map((r) => (TIME.test(r.end) ? minutesOf(r.end) : 0)),
    );
    const start = Math.min(last + 60, DAY_MINUTES - 60);
    if (start < last) return null;
    return {
        end: timeOf(Math.min(start + 120, DAY_MINUTES)),
        start: timeOf(start),
    };
}

/** The schedule with the ranges of a day given to every other worked day. */
export function copyToWorkedDays(
    schedule: WorkSchedule,
    from: string,
): WorkSchedule {
    const ranges = schedule[from] ?? [];
    return Object.fromEntries(
        WEEKDAYS.map((day) => [
            day,
            schedule[day]?.length ? ranges.map((r) => ({ ...r })) : [],
        ]),
    );
}
