import type { DurationUnit, ILocale } from '@busypeople/locales/types/locale';

export type { DurationUnit };

import { Duration } from 'luxon';

const UNIT_ORDER: DurationUnit[] = [
    'milliseconds',
    'seconds',
    'minutes',
    'hours',
    'days',
];

/**
 * All luxon duration unit keys ordered largest to smallest. Used to keep the
 * most-significant components when applying {@link IFormatNanosecondsOptions.maxParts}.
 */
const ALL_UNITS_DESC = [
    'years',
    'quarters',
    'months',
    'weeks',
    'days',
    'hours',
    'minutes',
    'seconds',
    'milliseconds',
] as const;

type AllDurationUnit = (typeof ALL_UNITS_DESC)[number];

/**
 * Trims a duration to its top `maxParts` non-zero components, taken from the
 * largest unit downward.
 */
function trimToMaxParts(
    dur: Duration,
    maxParts: number,
    luxonLocale: string,
): Duration {
    if (!Number.isFinite(maxParts) || maxParts < 1) {
        return dur;
    }
    const obj = dur.toObject();
    const kept: Partial<Record<AllDurationUnit, number>> = {};
    let count = 0;
    for (const u of ALL_UNITS_DESC) {
        const v = obj[u];
        if (typeof v === 'number' && v !== 0) {
            kept[u] = v;
            count++;
            if (count >= maxParts) {
                break;
            }
        }
    }
    if (Object.keys(kept).length === 0) {
        return dur;
    }
    return Duration.fromObject(kept, { locale: luxonLocale });
}

/**
 * Formats a nanosecond value as a human-readable duration string.
 *
 * @param ns          - Duration in nanoseconds as a string.
 * @param locale      - Locale for formatting.
 * @param unitDisplay - Intl unit display style (`"long"`, `"short"`, `"narrow"`).
 * @param maxUnit     - Largest unit to display (e.g. `"hours"` shows "48 hours" instead of "2 days").
 * @param maxParts    - Maximum number of components to render, taken from the
 *                      largest non-zero unit downward. `2` (default) renders e.g.
 *                      `"1 year and 26 days"`; `4` renders e.g.
 *                      `"1 year, 26 days, 12 hours and 25 minutes"`. Set `0` or
 *                      negative to disable trimming.
 */
export function formatNanoseconds(
    ns: string,
    locale?: ILocale,
    unitDisplay?: Intl.NumberFormatOptions['unitDisplay'],
    maxUnit?: DurationUnit,
    maxParts: number = 2,
): string {
    const ms = Number(ns) / 1_000_000;
    const luxonLocale = locale?.luxonCode || 'en-US';
    let dur: Duration = Duration.fromMillis(ms, { locale: luxonLocale });

    if (maxUnit) {
        const maxIndex = UNIT_ORDER.indexOf(maxUnit);
        const units = UNIT_ORDER.slice(0, maxIndex + 1);
        dur = dur.shiftTo(...units);
        // Strip zero-valued units (e.g. "31 days, 0 hours" → "31 days")
        const nonZero: Partial<Record<DurationUnit, number>> = {};
        for (const u of units) {
            const v = dur.get(u);
            if (v !== 0) nonZero[u] = v;
        }
        if (Object.keys(nonZero).length > 0) {
            dur = Duration.fromObject(nonZero, { locale: luxonLocale });
        }
    } else {
        dur = dur.rescale();
    }

    dur = trimToMaxParts(dur, maxParts, luxonLocale);

    return dur.toHuman({ unitDisplay });
}

/**
 * Builds a regex that matches any unit alias from the given map.
 * Longer aliases are tried first so that e.g. "ms" matches before "m".
 */
function buildPattern(unitMap: Record<string, DurationUnit>): RegExp {
    const aliases = Object.keys(unitMap).sort((a, b) => b.length - a.length);
    const group = aliases.join('|');
    return new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(${group})(?![a-z])`, 'gi');
}

/**
 * Parses a human-readable duration string into a luxon {@link Duration}.
 *
 * Unit aliases are defined by the locale's `durationUnits` map.
 * Supports patterns like `"1h30m"`, `"2d 4h"`, `"90s"`, `"1 hour 30 minutes"`.
 *
 * @param input  - The human-readable duration string.
 * @param locale - The locale providing unit aliases.
 * @returns A luxon Duration, or `null` if the input cannot be parsed.
 */
export function parseDuration(input: string, locale: ILocale): Duration | null {
    const text = input.trim();
    if (!text) return null;

    const units = locale.durationUnits;
    const pattern = buildPattern(units);
    const parts: Record<string, number> = {};
    let matched = false;

    for (const match of text.matchAll(pattern)) {
        const value = parseFloat(match[1]);
        const unit = units[match[2].toLowerCase()];
        if (!unit) continue;
        parts[unit] = (parts[unit] ?? 0) + value;
        matched = true;
    }

    if (!matched) return null;

    return Duration.fromObject(parts, {
        locale: locale.luxonCode,
    });
}
