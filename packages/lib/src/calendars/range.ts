import { DateTime } from 'luxon';

/** A calendar view. */
export type CalendarView = 'day' | 'month' | 'week';

/** 1 (Monday) to 7 (Sunday), as Luxon counts weekdays. */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

/** Regions whose week starts on Sunday (the others: Monday). */
const SUNDAY_FIRST = new Set([
    'AG',
    'AS',
    'BR',
    'BS',
    'BT',
    'BW',
    'BZ',
    'CA',
    'CN',
    'CO',
    'DM',
    'DO',
    'ET',
    'GT',
    'GU',
    'HK',
    'HN',
    'ID',
    'IL',
    'IN',
    'JM',
    'JP',
    'KE',
    'KH',
    'KR',
    'LA',
    'MH',
    'MM',
    'MO',
    'MT',
    'MX',
    'MZ',
    'NI',
    'NP',
    'PA',
    'PE',
    'PH',
    'PK',
    'PR',
    'PT',
    'PY',
    'SA',
    'SG',
    'SV',
    'TH',
    'TT',
    'TW',
    'UM',
    'US',
    'VE',
    'VI',
    'WS',
    'YE',
    'ZA',
    'ZW',
]);

/**
 * The first day of the week for a locale (`fr_FR`, `en-US`…): Sunday in
 * the US and a few other regions, Monday elsewhere (and when unknown).
 */
export function weekStart(locale: string): Weekday {
    const region = locale.replace('_', '-').split('-')[1]?.toUpperCase();
    return region && SUNDAY_FIRST.has(region) ? 7 : 1;
}

/** The days a view shows, and the range to fetch for them. */
export interface IViewRange {
    /** Each day shown, at midnight local time, in order. */
    days: DateTime[];
    /** The start of the first day shown. */
    from: DateTime;
    /** The start of the day after the last one shown (excluded). */
    to: DateTime;
}

/** The start of the week holding `day`, the week starting on `first`. */
export function startOfWeek(day: DateTime, first: Weekday): DateTime {
    const back = (day.weekday - first + 7) % 7;
    return day.startOf('day').minus({ days: back });
}

/**
 * The days a view shows around `anchor`: that day, its week, or the whole
 * weeks covering its month (as a month grid shows them).
 */
export function viewRange(
    view: CalendarView,
    anchor: DateTime,
    first: Weekday,
): IViewRange {
    let from: DateTime;
    let count: number;
    switch (view) {
        case 'day':
            from = anchor.startOf('day');
            count = 1;
            break;
        case 'week':
            from = startOfWeek(anchor, first);
            count = 7;
            break;
        case 'month': {
            from = startOfWeek(anchor.startOf('month'), first);
            const last = startOfWeek(anchor.endOf('month'), first);
            count = Math.round(last.diff(from, 'days').days) + 7;
            break;
        }
    }
    const days = Array.from({ length: count }, (_, i) =>
        from.plus({ days: i }),
    );
    return { days, from, to: from.plus({ days: count }) };
}

/** The anchor of the next (`1`) or previous (`-1`) view. */
export function shiftAnchor(
    view: CalendarView,
    anchor: DateTime,
    step: -1 | 1,
): DateTime {
    switch (view) {
        case 'day':
            return anchor.plus({ days: step });
        case 'week':
            return anchor.plus({ weeks: step });
        case 'month':
            return anchor.plus({ months: step });
    }
}

/**
 * The day a week stands for when going to its month: its middle, so a
 * week across two months opens the one holding most of it (ISO weeks
 * belong to the month of their Thursday the same way).
 */
export function midWeek(day: DateTime, first: Weekday): DateTime {
    return startOfWeek(day, first).plus({ days: 3 });
}
