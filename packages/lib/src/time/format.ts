import { getDateTime } from '@busypeople/lib/time/parse';
import { AnyTimeValue } from '@busypeople/lib/time/types';
import { ILocale } from '@busypeople/locales/types/locale';

import { DateTime, type DateTimeFormatOptions } from 'luxon';

// Luxon's format presets, re-exported for the pages. Not all are used yet:
// they are kept on purpose, so each is tagged `@public` for knip.
/** @public */ export const DATE_SHORT = DateTime.DATE_SHORT;
/** @public */ export const DATE_MED = DateTime.DATE_MED;
/** @public */ export const DATE_MED_WITH_WEEKDAY =
    DateTime.DATE_MED_WITH_WEEKDAY;
/** @public */ export const DATE_FULL = DateTime.DATE_FULL;
/** @public */ export const DATE_HUGE = DateTime.DATE_HUGE;
/** @public */ export const TIME_SIMPLE = DateTime.TIME_SIMPLE;
/** @public */ export const TIME_WITH_SECONDS = DateTime.TIME_WITH_SECONDS;
/** @public */ export const TIME_WITH_SHORT_OFFSET =
    DateTime.TIME_WITH_SHORT_OFFSET;
/** @public */ export const TIME_WITH_LONG_OFFSET =
    DateTime.TIME_WITH_LONG_OFFSET;
/** @public */ export const TIME_24_SIMPLE = DateTime.TIME_24_SIMPLE;
/** @public */ export const TIME_24_WITH_SECONDS =
    DateTime.TIME_24_WITH_SECONDS;
/** @public */ export const TIME_24_WITH_SHORT_OFFSET =
    DateTime.TIME_24_WITH_SHORT_OFFSET;
/** @public */ export const TIME_24_WITH_LONG_OFFSET =
    DateTime.TIME_24_WITH_LONG_OFFSET;
/** @public */ export const DATETIME_SHORT = DateTime.DATETIME_SHORT;
/** @public */ export const DATETIME_SHORT_WITH_SECONDS =
    DateTime.DATETIME_SHORT_WITH_SECONDS;
/** @public */ export const DATETIME_MED = DateTime.DATETIME_MED;
/** @public */ export const DATETIME_MED_WITH_SECONDS =
    DateTime.DATETIME_MED_WITH_SECONDS;
/** @public */ export const DATETIME_MED_WITH_WEEKDAY =
    DateTime.DATETIME_MED_WITH_WEEKDAY;
/** @public */ export const DATETIME_FULL = DateTime.DATETIME_FULL;
/** @public */ export const DATETIME_FULL_WITH_SECONDS =
    DateTime.DATETIME_FULL_WITH_SECONDS;
/** @public */ export const DATETIME_HUGE = DateTime.DATETIME_HUGE;
/** @public */ export const DATETIME_HUGE_WITH_SECONDS =
    DateTime.DATETIME_HUGE_WITH_SECONDS;

// Map of Go time format elements to Luxon format elements.
// From https://go.dev/src/time/format.go
// To https://moment.github.io/luxon/#/parsing?id=table-of-tokens
const goToLuxonMapping: Record<string, string> = {
    '-070000': 'ZZZ',
    '-0700': 'ZZZ',
    '-07:00': 'ZZ',
    '-07:00:00': 'ZZ',
    // Timezone
    '-07': 'Z',
    '.0': '.S',
    '.00': '.SSS',
    '.000': '.SSS',
    '.0000': '.SSS',
    '.00000': '.SSS',
    '.000000': '.SSS',
    '.0000000': '.SSS',
    '.00000000': '.SSS',
    '.000000000': '.SSS',
    // Fractional second
    '.9': '.S',
    '.99': '.SSS',
    '.999': '.SSS',
    '.9999': '.SSS',
    '.99999': '.SSS',
    '.999999': '.SSS',
    '.9999999': '.SSS',
    '.99999999': '.SSS',
    '.999999999': '.SSS',
    // Month
    '1': 'M',
    '01': 'MM',
    // Day of the month
    '02': 'dd',
    '2': 'd',
    _2: 'dd',
    // Day of the year
    '002': 'ooo',
    __2: 'ooo',
    // Hour
    '3': 'h',
    '03': 'hh',
    // Minute
    '4': 'm',
    '04': 'mm',
    // Second
    '5': 's',
    '05': 'ss',
    // Year
    '06': 'yy',
    '15': 'HH',
    '2006': 'yyyy',
    // Month as string
    Jan: 'MMM',

    January: 'MMMM',
    // Day of the week as string
    Mon: 'EEE',
    Monday: 'EEEE',
    MST: 'z',
    // AM/PM
    pm: 'a',

    PM: 'A',
    Z07: 'ZZZ',
    'Z07:00': 'ZZ',
    'Z07:00:00': 'ZZ',
    Z0700: 'ZZZ',
    Z070000: 'ZZZ',
};

const goTimeToLuxonFormatDict = new Set<[string, string]>();

// Sort by length descending to replace longer patterns first and store them in a Set to keep the order.
Object.keys(goToLuxonMapping)
    .sort((a, b) => b.length - a.length)
    .forEach((key) => {
        goTimeToLuxonFormatDict.add([key, goToLuxonMapping[key]]);
    });

/**
 * Converts a Go time format string to a Luxon format string.
 *
 * @param goFormat - The Go time format string (e.g., "2006-01-02 15:04:05").
 * @returns The equivalent Luxon format string (e.g., "YYYY-MM-DD HH:mm:ss").
 */
export const goTimeToLuxonFormat = (format: string): string => {
    goTimeToLuxonFormatDict.forEach(([go, mom]) => {
        format = format.replace(go, mom);
    });
    return format;
};

export function formatDateTime(val: AnyTimeValue, format: string): string {
    const date = getDateTime(val);

    if (!date) {
        return 'N/A';
    }

    return date.toFormat(goTimeToLuxonFormat(format));
}

/**
 * Formats a time value using the locale-aware Luxon `toLocaleString`.
 *
 * @param val    - The time value to format.
 * @param locale - Locale to use. When omitted the system locale is used.
 * @param opts   - Luxon {@link DateTimeFormatOptions} (defaults to {@link DateTime.DATETIME_SHORT}).
 */
export function formatDateTimeLocalized(
    val: AnyTimeValue,
    locale?: ILocale,
    opts: DateTimeFormatOptions = DateTime.DATETIME_SHORT,
): string {
    const date = getDateTime(val);

    if (!date) {
        return 'N/A';
    }

    return date.setLocale(locale?.luxonCode ?? 'en-US').toLocaleString(opts);
}
