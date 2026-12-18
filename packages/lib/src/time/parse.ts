import { type AnyTimeValue } from '@busypeople/lib/time/types';

import { DateTime, Zone } from 'luxon';
import { zones } from 'tzdata';

/**
 * getDateTime() returns a date time object from a given time value.
 *
 * @param val       - The time value to convert.
 * @param forceTz   - Timezone to use.
 *                      If provided and valid, it overrides the timezone of the input date time.
 *                      If not provided,
 *                          If input is a DateTime object, timezone is kept.
 *                          Elsewhere, locale zone is applied.
 * @returns A DateTime object or null if the conversion fails.
 */
export function getDateTime(
    val: AnyTimeValue,
    forceTz?: string,
): DateTime | null {
    let m: DateTime;

    if (DateTime.isDateTime(val)) {
        m = val;
    } else if (val instanceof Date) {
        m = DateTime.fromJSDate(val);
    } else if (typeof val === 'number') {
        m = DateTime.fromMillis(val);
    } else if (typeof val === 'string') {
        m = DateTime.fromISO(val);
        if (!m.isValid) {
            return null;
        }
    } else {
        return null;
    }
    return m.setZone(resolveTZ(m, forceTz));
}

/**
 * getDate() returns a Date object from a given time value.
 */
export function getDate(val: AnyTimeValue): Date | null {
    const m = getDateTime(val);
    return m ? m.toJSDate() : null;
}

const luxonValidTimezones = Object.entries(zones)
    .filter(([_, v]) => Array.isArray(v))
    .map(([zoneName, _]) => zoneName)
    .filter((tz) => DateTime.local().setZone(tz).isValid);

function resolveTZ(m: DateTime, forceTz?: string): Zone {
    if (forceTz && luxonValidTimezones.includes(forceTz)) {
        return DateTime.local().setZone(forceTz).zone;
    }
    return m.zone.isValid ? m.zone : DateTime.now().zone;
}
