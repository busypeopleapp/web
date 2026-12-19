import { DateTime, IANAZone } from 'luxon';
import { zones as tzdataZones } from 'tzdata';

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
 * The zones' IANA names: the engine's own, else tzdata's (React Native's
 * Hermes has no `Intl.supportedValuesOf`).
 */
function zoneNames(): string[] {
    // Absent from some engines, whatever the types say.
    const supported = Intl.supportedValuesOf as
        typeof Intl.supportedValuesOf | undefined;
    if (typeof supported === 'function') return supported('timeZone');
    // Zones are arrays of rules there; links (old names) are strings.
    return Object.entries(tzdataZones)
        .filter(([, rules]) => Array.isArray(rules))
        .map(([name]) => name);
}

/**
 * The time zones the engine knows (tzdata's where it can't list them),
 * with UTC, sorted by their offset at `now` then by name.
 */
export function timeZoneOptions(
    now: DateTime = DateTime.now(),
): ITimeZoneOption[] {
    const zones = new Set(zoneNames());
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
