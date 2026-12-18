import { isNullOrUndefined } from '@busypeople/lib/assertions/empty';
import { isDateTimeValue } from '@busypeople/lib/assertions/time';
import { getDateTime } from '@busypeople/lib/time/parse';

import { DateTime } from 'luxon';

/**
 * Ensures that the provided value is a string or transforms it into string.
 */
export function ensureString(v: unknown): string {
    if (typeof v === 'string') {
        return v;
    }
    if (isNullOrUndefined(v)) {
        return '';
    }
    if (['bigint', 'boolean', 'number'].includes(typeof v)) {
        return v.toString();
    }
    if (isDateTimeValue(v)) {
        return (getDateTime(v) as DateTime).toString();
    }
    return '[not a string]';
}
