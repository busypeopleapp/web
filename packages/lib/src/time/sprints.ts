import { DateTime } from 'luxon';

/** Days of the week, as the server names them, Monday first. */
export const WEEKDAYS = [
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday',
    'saturday',
    'sunday',
] as const;

export type Weekday = (typeof WEEKDAYS)[number];

/** Sprint settings of a project. */
export interface ISprintSettings {
    /** First day of sprint 1, `YYYY-MM-DD`. */
    beginDate: string;
    /** Length of every sprint in days. */
    lengthDays: number;
}

/** Parses a `YYYY-MM-DD` date as a local calendar day. */
export function parseDay(day: string): DateTime {
    return DateTime.fromISO(day).startOf('day');
}

/** Formats a calendar day as `YYYY-MM-DD`. */
export function formatDay(day: DateTime): string {
    return day.toISODate() ?? '';
}

/** Whole days from `from` to `to` (negative when `to` is before `from`). */
function daysBetween(from: DateTime, to: DateTime): number {
    return Math.round(to.startOf('day').diff(from.startOf('day'), 'days').days);
}

/** The weekday of a calendar day. */
export function weekdayOf(day: DateTime): Weekday {
    return WEEKDAYS[day.weekday - 1];
}

/**
 * The first day on `weekday`, starting from `day` itself (`day` when it
 * already falls on it).
 */
export function snapToWeekday(day: DateTime, weekday: Weekday): DateTime {
    const target = WEEKDAYS.indexOf(weekday) + 1;
    return day.startOf('day').plus({ days: (target - day.weekday + 7) % 7 });
}

/**
 * First and last day (included) of sprint `n`: it starts
 * `(n - 1) × length` days after the begin date.
 */
export function sprintDates(
    settings: ISprintSettings,
    n: number,
): { end: DateTime; start: DateTime } {
    const start = parseDay(settings.beginDate).plus({
        days: (n - 1) * settings.lengthDays,
    });
    return { end: start.plus({ days: settings.lengthDays - 1 }), start };
}

/**
 * Number of the sprint a day falls in. Days before the begin date give a
 * number below 1.
 */
export function sprintAt(settings: ISprintSettings, day: DateTime): number {
    return (
        Math.floor(
            daysBetween(parseDay(settings.beginDate), day) /
                settings.lengthDays,
        ) + 1
    );
}

/**
 * How far `today` is in a sprint: the days elapsed, today included, capped
 * between 0 and the length, and the matching ratio (0 to 1). A sprint stays
 * at 100% past its end, until it is closed.
 */
export function sprintProgress(
    startDate: string,
    lengthDays: number,
    today: DateTime,
): { elapsed: number; ratio: number } {
    const elapsed = Math.min(
        lengthDays,
        Math.max(0, daysBetween(parseDay(startDate), today) + 1),
    );
    return { elapsed, ratio: lengthDays > 0 ? elapsed / lengthDays : 0 };
}

/** The sprint ending on `endDate` (included) is over on `today`. */
export function sprintEnded(endDate: string, today: DateTime): boolean {
    return daysBetween(parseDay(endDate), today) > 0;
}
