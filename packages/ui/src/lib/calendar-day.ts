import { DateTime } from '@busypeople/lib/time/types';

/**
 * A day for the calendar, which works in the browser's time zone while a
 * `DateTime` has its own: the same day, month and year.
 */
export function calendarDay(at: DateTime): Date {
    return new Date(at.year, at.month - 1, at.day);
}

/** The day picked in the calendar, at midnight in a zone (the app's). */
export function pickedDay(day: Date, zone?: string): DateTime {
    return DateTime.fromObject(
        {
            day: day.getDate(),
            month: day.getMonth() + 1,
            year: day.getFullYear(),
        },
        { zone },
    );
}
