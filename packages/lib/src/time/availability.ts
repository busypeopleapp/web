import { DateTime } from 'luxon';

/** Free slot lengths, in minutes: from 5 to a day, by 5. */
const SLOT_MIN = 5;
export const SLOT_MAX = 1440;
export const SLOT_STEP = 5;

/**
 * A length typed in minutes, as a valid free slot length: rounded to the
 * nearest step, within bounds; null when it isn't a number.
 */
export function slotLength(typed: string): null | number {
    const minutes = Number(typed.trim());
    if (!typed.trim() || !Number.isFinite(minutes)) return null;
    const stepped = Math.round(minutes / SLOT_STEP) * SLOT_STEP;
    return Math.min(SLOT_MAX, Math.max(SLOT_MIN, stepped));
}

/** A length split into hours and minutes, to name it. */
export function lengthParts(minutes: number): {
    hours: number;
    minutes: number;
} {
    return { hours: Math.floor(minutes / 60), minutes: minutes % 60 };
}

/**
 * How far ahead of `mine` their time zone is right now, in minutes
 * (negative: behind); null when their zone is unknown.
 */
export function zoneGap(
    theirs: string,
    mine: string,
    now: DateTime = DateTime.now(),
): null | number {
    const them = now.setZone(theirs);
    const me = now.setZone(mine);
    if (!them.isValid || !me.isValid) return null;
    return them.offset - me.offset;
}

/** A time zone's place, to name it: `Europe/New_York` is "New York". */
export function zonePlace(zone: string): string {
    return (zone.split('/').pop() ?? zone).replaceAll('_', ' ');
}

/** Whether a time is today, tomorrow or later, in `zone`. */
export function dayOf(
    at: DateTime,
    zone: string,
    now: DateTime = DateTime.now(),
): 'later' | 'today' | 'tomorrow' {
    const day = at.setZone(zone).startOf('day');
    const today = now.setZone(zone).startOf('day');
    if (+day === +today) return 'today';
    if (+day === +today.plus({ days: 1 })) return 'tomorrow';
    return 'later';
}
