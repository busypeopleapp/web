import { DateTime } from 'luxon';

/** RFC 5545 weekday codes, Monday first. */
export const WEEKDAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'] as const;
export type WeekdayCode = (typeof WEEKDAYS)[number];

/** How a repeating event ends. */
export type RecurrenceEnd =
    | { count: number; kind: 'count' }
    | { date: string; kind: 'until' }
    | { kind: 'never' };

/**
 * A repeat rule the editor handles: a frequency, every `interval` of it,
 * on some weekdays (weekly), on a day of the month or the nth weekday
 * (monthly), and how it ends.
 */
export interface IRecurrence {
    end: RecurrenceEnd;
    freq: 'DAILY' | 'MONTHLY' | 'WEEKLY' | 'YEARLY';
    interval: number;
    /** Monthly: on the same date, or the same nth weekday (2nd Tuesday). */
    monthly?: 'date' | 'weekday';
    /** Weekly: the days, Monday first. */
    weekdays?: WeekdayCode[];
}

/** The weekday code of a date. */
export function weekdayCode(day: DateTime): WeekdayCode {
    return WEEKDAYS[day.weekday - 1];
}

/**
 * Which of its weekday in the month a date is: 1 to 4, or -1 for the
 * last (a 5th is always the last).
 */
export function nthWeekday(day: DateTime): number {
    const n = Math.ceil(day.day / 7);
    return day.plus({ weeks: 1 }).month !== day.month ? -1 : n;
}

/**
 * The RRULE of a rule, for an event starting at `start` (its date gives
 * the monthly day or weekday; its zone, the local end of an UNTIL day).
 */
export function buildRecurrence(rule: IRecurrence, start: DateTime): string {
    const parts = [`FREQ=${rule.freq}`];
    if (rule.interval > 1) parts.push(`INTERVAL=${Math.floor(rule.interval)}`);
    if (rule.freq === 'WEEKLY' && rule.weekdays?.length) {
        const days = WEEKDAYS.filter((d) => rule.weekdays!.includes(d));
        parts.push(`BYDAY=${days.join(',')}`);
    }
    if (rule.freq === 'MONTHLY') {
        parts.push(
            rule.monthly === 'weekday'
                ? `BYDAY=${nthWeekday(start)}${weekdayCode(start)}`
                : `BYMONTHDAY=${start.day}`,
        );
    }
    if (rule.end.kind === 'count') {
        parts.push(`COUNT=${Math.max(1, Math.floor(rule.end.count))}`);
    } else if (rule.end.kind === 'until') {
        // Through the end of that day, where the event happens.
        const until = DateTime.fromISO(rule.end.date, { zone: start.zone })
            .endOf('day')
            .toUTC()
            .toFormat("yyyyMMdd'T'HHmmss'Z'");
        parts.push(`UNTIL=${until}`);
    }
    return parts.join(';');
}

/**
 * A rule read back, or `null` for one the editor doesn't handle (made
 * elsewhere): it is then kept as it is, as a custom rule.
 */
export function parseRecurrence(
    rrule: string,
    zone = 'utc',
): IRecurrence | null {
    const fields = new Map<string, string>();
    for (const part of rrule.replace(/^RRULE:/i, '').split(';')) {
        const [key, value] = part.split('=');
        if (!key || value === undefined) return null;
        fields.set(key.toUpperCase(), value.toUpperCase());
    }
    const freq = fields.get('FREQ');
    if (
        freq !== 'DAILY' &&
        freq !== 'WEEKLY' &&
        freq !== 'MONTHLY' &&
        freq !== 'YEARLY'
    ) {
        return null;
    }
    const known = new Set([
        'FREQ',
        'INTERVAL',
        'BYDAY',
        'BYMONTHDAY',
        'COUNT',
        'UNTIL',
        'WKST',
    ]);
    if ([...fields.keys()].some((k) => !known.has(k))) return null;
    const interval = Number(fields.get('INTERVAL') ?? 1);
    if (!Number.isInteger(interval) || interval < 1) return null;
    const rule: IRecurrence = { end: { kind: 'never' }, freq, interval };

    const byDay = fields.get('BYDAY');
    if (freq === 'WEEKLY' && byDay) {
        const days = byDay.split(',');
        if (!days.every((d) => (WEEKDAYS as readonly string[]).includes(d))) {
            return null;
        }
        rule.weekdays = days as WeekdayCode[];
    } else if (freq === 'MONTHLY') {
        if (byDay) {
            if (!/^(-1|[1-4])(MO|TU|WE|TH|FR|SA|SU)$/.test(byDay)) return null;
            rule.monthly = 'weekday';
        } else {
            rule.monthly = 'date';
        }
    } else if (byDay || fields.has('BYMONTHDAY')) {
        return null;
    }

    const count = fields.get('COUNT');
    const until = fields.get('UNTIL');
    if (count) {
        const n = Number(count);
        if (!Number.isInteger(n) || n < 1) return null;
        rule.end = { count: n, kind: 'count' };
    } else if (until) {
        const at = DateTime.fromFormat(until, "yyyyMMdd'T'HHmmss'Z'", {
            zone: 'utc',
        }).isValid
            ? DateTime.fromFormat(until, "yyyyMMdd'T'HHmmss'Z'", {
                  zone: 'utc',
              })
            : DateTime.fromFormat(until, 'yyyyMMdd', { zone: 'utc' });
        if (!at.isValid) return null;
        rule.end = { date: at.setZone(zone).toISODate()!, kind: 'until' };
    }
    return rule;
}

/** The repeat choices offered for an event starting at `start`. */
export type RecurrencePreset =
    | 'daily'
    | 'monthly'
    | 'monthly-weekday'
    | 'none'
    | 'weekdays'
    | 'weekly'
    | 'yearly';

/** A preset's rule, for an event starting at `start`; none: `''`. */
export function presetRecurrence(
    preset: RecurrencePreset,
    start: DateTime,
): string {
    const never = { kind: 'never' } as const;
    switch (preset) {
        case 'none':
            return '';
        case 'daily':
            return buildRecurrence(
                { end: never, freq: 'DAILY', interval: 1 },
                start,
            );
        case 'weekly':
            return buildRecurrence(
                {
                    end: never,
                    freq: 'WEEKLY',
                    interval: 1,
                    weekdays: [weekdayCode(start)],
                },
                start,
            );
        case 'weekdays':
            return buildRecurrence(
                {
                    end: never,
                    freq: 'WEEKLY',
                    interval: 1,
                    weekdays: ['MO', 'TU', 'WE', 'TH', 'FR'],
                },
                start,
            );
        case 'monthly':
            return buildRecurrence(
                { end: never, freq: 'MONTHLY', interval: 1, monthly: 'date' },
                start,
            );
        case 'monthly-weekday':
            return buildRecurrence(
                {
                    end: never,
                    freq: 'MONTHLY',
                    interval: 1,
                    monthly: 'weekday',
                },
                start,
            );
        case 'yearly':
            return buildRecurrence(
                { end: never, freq: 'YEARLY', interval: 1 },
                start,
            );
    }
}

/** The preset a rule is, for an event starting at `start`, if one. */
export function recurrencePreset(
    rrule: string,
    start: DateTime,
): null | RecurrencePreset {
    const presets: RecurrencePreset[] = [
        'none',
        'daily',
        'weekly',
        'weekdays',
        'monthly',
        'monthly-weekday',
        'yearly',
    ];
    return presets.find((p) => presetRecurrence(p, start) === rrule) ?? null;
}
