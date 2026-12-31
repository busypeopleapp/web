import { IANAZone, Settings } from 'luxon';

/** The device's time zone. */
export const DEVICE_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;

/**
 * The zone dates are shown in: the user's, when set and known here, else
 * the device's.
 *
 * @param zone - The user's time zone (null: the device's).
 */
export function effectiveZone(zone: null | string | undefined): string {
    return zone && IANAZone.isValidZone(zone) ? zone : DEVICE_ZONE;
}

const canonical = (zone: string) =>
    Intl.DateTimeFormat(undefined, { timeZone: zone }).resolvedOptions()
        .timeZone;

/** Whether a zone is the device's, under this name or another. */
export function isDeviceZone(zone: string): boolean {
    return zone === DEVICE_ZONE || canonical(zone) === canonical(DEVICE_ZONE);
}

let applied: string | undefined;

/**
 * Makes Luxon's local dates (`DateTime.now()`, `fromISO` without a zone…)
 * use the user's time zone, or the device's.
 *
 * @param zone - The user's time zone (null: the device's).
 */
export function applyTimeZone(zone: null | string | undefined): void {
    const next = effectiveZone(zone);
    if (next === applied) return;
    applied = next;
    Settings.defaultZone = next === DEVICE_ZONE ? 'system' : next;
}
