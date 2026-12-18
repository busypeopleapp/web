import {
    type CalendarView,
    startOfWeek,
    type Weekday,
} from '@busypeople/lib/calendars/range';

import { DateTime } from 'luxon';

/** The path segment of each view: `/calendar/{id}/{unit}/{value}`. */
const UNITS: Record<CalendarView, string> = {
    day: 'days',
    month: 'months',
    week: 'weeks',
};

/**
 * A calendar's page at a view and a day: `days/2026-11-27`,
 * `weeks/2026-48` (ISO weeks) or `months/2026-11`. A week starting on
 * another day than Monday is named after the ISO week of its Monday.
 */
export function periodPath(
    calendar: string,
    view: CalendarView,
    date: DateTime,
    first: Weekday,
): string {
    let value: string;
    if (view === 'day') {
        value = date.toISODate()!;
    } else if (view === 'month') {
        value = date.toFormat('yyyy-MM');
    } else {
        const start = startOfWeek(date, first);
        const monday = start.plus({ days: (8 - start.weekday) % 7 });
        value = monday.toFormat('kkkk-WW');
    }
    return `/calendar/${calendar}/${UNITS[view]}/${value}`;
}

/** An event's link: its week, the event pulsing; `at`: an occurrence's day. */
export function eventPath(calendar: string, event: string, at?: DateTime) {
    const path = `/calendar/${calendar}/events/${event}`;
    return at ? `${path}?at=${at.toISODate()}` : path;
}

/**
 * The view and day a path names (`days`, `weeks` or `months` and its
 * value), or null when it names none or a wrong one.
 */
export function parsePeriod(
    unit: string | undefined,
    value: string | undefined,
): null | { date: DateTime; view: CalendarView } {
    if (!value) return null;
    let date: DateTime | null = null;
    let view: CalendarView | null = null;
    if (unit === 'days' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
        date = DateTime.fromISO(value);
        view = 'day';
    }
    const week = unit === 'weeks' && /^(\d{4})-(\d{1,2})$/.exec(value);
    if (week) {
        date = DateTime.fromObject({
            weekday: 1,
            weekNumber: Number(week[2]),
            weekYear: Number(week[1]),
        });
        // A 53rd week a year doesn't have rolls over: refused.
        if (date.isValid && date.weekNumber !== Number(week[2])) date = null;
        view = 'week';
    }
    const month = unit === 'months' && /^(\d{4})-(\d{2})$/.exec(value);
    if (month) {
        date = DateTime.fromObject({
            day: 1,
            month: Number(month[2]),
            year: Number(month[1]),
        });
        view = 'month';
    }
    return date?.isValid && view ? { date, view } : null;
}
