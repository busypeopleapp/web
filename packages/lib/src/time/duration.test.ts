import {
    formatNanoseconds,
    parseDuration,
} from '@busypeople/lib/time/duration';
import en_US from '@busypeople/locales/en_US';
import fr_FR from '@busypeople/locales/fr_FR';

import { describe, it } from 'vitest';

describe.concurrent('@busypeople/lib/time/duration', () => {
    describe.concurrent('formatNanoseconds()', () => {
        it.concurrent('formats with maxUnit=hours', ({ expect }) => {
            // 2 days in nanoseconds
            const ns = String(2 * 24 * 60 * 60 * 1e9);
            const result = formatNanoseconds(ns, en_US, 'long', 'hours');
            expect(result).toContain('48');
            expect(result).toContain('hour');
            expect(result).not.toContain('day');
        });

        it.concurrent('formats with maxUnit=minutes', ({ expect }) => {
            // 2 hours in nanoseconds
            const ns = String(2 * 60 * 60 * 1e9);
            const result = formatNanoseconds(ns, en_US, 'long', 'minutes');
            expect(result).toContain('120');
            expect(result).toContain('minute');
            expect(result).not.toContain('hour');
        });

        it.concurrent('rescales normally without maxUnit', ({ expect }) => {
            const ns = String(2 * 24 * 60 * 60 * 1e9);
            const result = formatNanoseconds(ns, en_US, 'long');
            expect(result).toContain('2');
            expect(result).toContain('day');
        });

        it.concurrent('strips zero-valued units with maxUnit', ({ expect }) => {
            // 31 days exactly — should not show "0 hours, 0 minutes, ..."
            const ns = String(31 * 24 * 60 * 60 * 1e9);
            const result = formatNanoseconds(ns, en_US, 'long', 'days');
            expect(result).toBe('31 days');
        });

        it.concurrent('keeps non-zero units with maxUnit', ({ expect }) => {
            // 1 day and 2 hours
            const ns = String((24 + 2) * 60 * 60 * 1e9);
            const result = formatNanoseconds(ns, en_US, 'long', 'days');
            expect(result).toContain('1 day');
            expect(result).toContain('2 hours');
            expect(result).not.toContain('minute');
        });
    });

    describe.concurrent('parseDuration()', () => {
        it.concurrent('parses short units', ({ expect }) => {
            const d = parseDuration('1h30m', en_US);
            expect(d).not.toBeNull();
            expect(d!.as('minutes')).toBe(90);
        });

        it.concurrent('parses with spaces', ({ expect }) => {
            const d = parseDuration('2d 4h 30m', en_US);
            expect(d).not.toBeNull();
            expect(d!.as('hours')).toBe(52.5);
        });

        it.concurrent('parses long units', ({ expect }) => {
            const d = parseDuration('1 hour 30 minutes', en_US);
            expect(d).not.toBeNull();
            expect(d!.as('minutes')).toBe(90);
        });

        it.concurrent('parses seconds', ({ expect }) => {
            const d = parseDuration('90s', en_US);
            expect(d).not.toBeNull();
            expect(d!.as('seconds')).toBe(90);
        });

        it.concurrent('parses milliseconds', ({ expect }) => {
            const d = parseDuration('500ms', en_US);
            expect(d).not.toBeNull();
            expect(d!.as('milliseconds')).toBe(500);
        });

        it.concurrent('parses decimal values', ({ expect }) => {
            const d = parseDuration('1.5h', en_US);
            expect(d).not.toBeNull();
            expect(d!.as('minutes')).toBe(90);
        });

        it.concurrent('accumulates duplicate units', ({ expect }) => {
            const d = parseDuration('1h 30m 15m', en_US);
            expect(d).not.toBeNull();
            expect(d!.as('minutes')).toBe(105);
        });

        it.concurrent('returns null for empty string', ({ expect }) => {
            expect(parseDuration('', en_US)).toBeNull();
        });

        it.concurrent('returns null for invalid input', ({ expect }) => {
            expect(parseDuration('hello', en_US)).toBeNull();
        });

        it.concurrent('returns null for whitespace only', ({ expect }) => {
            expect(parseDuration('   ', en_US)).toBeNull();
        });

        it.concurrent('parses French units', ({ expect }) => {
            const d = parseDuration('5 minutes, 30 secondes', fr_FR);
            expect(d).not.toBeNull();
            expect(d!.as('seconds')).toBe(330);
            expect(d!.locale).toBe('fr-FR');
        });

        it.concurrent('parses with "and" connector', ({ expect }) => {
            const d = parseDuration('3 hours and 10 seconds', en_US);
            expect(d).not.toBeNull();
            expect(d!.as('seconds')).toBe(10810);
        });

        it.concurrent('parses with "et" connector', ({ expect }) => {
            const d = parseDuration('3 heures et 10minutes', fr_FR);
            expect(d).not.toBeNull();
            expect(d!.as('seconds')).toBe(11400);
        });

        it.concurrent('does not match partial unit words', ({ expect }) => {
            // "mois" is not a supported unit — "m" should not match inside it
            expect(parseDuration('2 mois', fr_FR)).toBeNull();
        });
    });
});
