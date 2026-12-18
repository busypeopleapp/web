import { getDateTime } from '@busypeople/lib/time/parse';
import { type AnyTimeValue } from '@busypeople/lib/time/types';

/**
 * Tells if the provided value is a date time value.
 */
export function isDateTimeValue(val: unknown): val is AnyTimeValue {
    return getDateTime(val as AnyTimeValue) !== null;
}
