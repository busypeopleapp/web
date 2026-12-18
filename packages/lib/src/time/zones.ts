import { DateTime, IANAZone } from 'luxon';

/** A time zone to pick: its IANA name and its offset now. */
export interface ITimeZoneOption {
    /** `UTC+01:00 · Europe/Paris`, underscores as spaces. */
    label: string;
    /** Minutes ahead of UTC, now. */
    offset: number;
    /** The IANA name. */
    zone: string;
}

/**
 * The time zones the browser knows, with UTC, sorted by their offset at
 * `now` then by name.
 */
export function timeZoneOptions(
    now: DateTime = DateTime.now(),
): ITimeZoneOption[] {
    const zones = new Set(Intl.supportedValuesOf('timeZone'));
    zones.add('UTC');
    return [...zones]
        .filter((zone) => IANAZone.isValidZone(zone))
        .map((zone) => {
            const at = now.setZone(zone);
            return {
                label: `UTC${at.toFormat('ZZ')} · ${zone.replaceAll('_', ' ')}`,
                offset: at.offset,
                zone,
            };
        })
        .sort((a, b) => a.offset - b.offset || a.zone.localeCompare(b.zone));
}

/** Lower case, without accents, underscores as spaces. */
function normalize(text: string): string {
    return text
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .replaceAll('_', ' ')
        .toLowerCase();
}

/**
 * The options whose name or offset contains every word typed, whatever the
 * case and accents: `paris`, `new york`, `utc+05`, `america sao`.
 */
export function searchTimeZones(
    options: ITimeZoneOption[],
    query: string,
): ITimeZoneOption[] {
    const words = normalize(query).split(/\s+/).filter(Boolean);
    if (words.length === 0) return options;
    return options.filter((o) => {
        const text = normalize(o.label);
        return words.every((word) => text.includes(word));
    });
}
