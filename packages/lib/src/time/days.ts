/**
 * Days and times of day as plain strings, as the server writes them: a
 * day `YYYY-MM-DD`, a time `HH:MM` (24 hours).
 */

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Whether a value is a day `YYYY-MM-DD`. */
export function isDay(value: unknown): value is string {
    return typeof value === 'string' && DAY.test(value);
}

/** Whether a value is a time `HH:MM` (24 hours). */
export function isTime(value: unknown): value is string {
    return typeof value === 'string' && TIME.test(value);
}

/**
 * The day of a date-time as written, in its own offset (a due date the
 * server sends at the start of its day): `2026-11-29T00:00:00+01:00`
 * gives `2026-11-29`. Null for none or another shape.
 */
export function dayOf(dateTime: null | string | undefined): null | string {
    const day = dateTime?.slice(0, 10);
    return isDay(day) ? day : null;
}
