import { getDateTime } from '@busypeople/lib/time/parse';
import { AnyTimeValue } from '@busypeople/lib/time/types';

import { DateTime } from 'luxon';

/**
 * isInPast returns true if the given date is in the past.
 *
 * @param date - Date to check.
 * @returns True if the date is in the past, false otherwise.
 */
export function isInPast(date: AnyTimeValue): boolean {
    const compared = getDateTime(date);

    if (!compared) {
        return false;
    }
    return compared.diff(DateTime.now()).as('milliseconds') < 0;
}

/**
 * isInFuture returns true if the given date is in the future.
 *
 * @param date - Date to check.
 * @returns True if the date is in the future, false otherwise.
 */
export function isInFuture(date: AnyTimeValue): boolean {
    const compared = getDateTime(date);

    if (!compared) {
        return false;
    }
    return compared.diff(DateTime.now()).as('milliseconds') > 0;
}

/**
 * secondsTo returns the number of seconds from now to the given date.
 *
 * @param date - Date to check.
 * @returns Number of seconds from now to the given date.
 */
export function secondsTo(date: AnyTimeValue): number {
    const compared = getDateTime(date);

    if (!compared) {
        return 0;
    }
    return Math.round(compared.diff(DateTime.now()).as('seconds'));
}
