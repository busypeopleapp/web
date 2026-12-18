import {
    formatDateTime,
    formatDateTimeLocalized,
    goTimeToLuxonFormat,
} from '@busypeople/lib/time/format';
import { ILocale } from '@busypeople/locales/types/locale';

import { DateTime } from 'luxon';
import { describe, it } from 'vitest';

function makeLocale(luxonCode: string): ILocale {
    return {
        code: luxonCode,
        country: '',
        durationUnits: {},
        flag: '',
        language: '',
        localizedName: '',
        luxonCode,
        messages: [],
        name: '',
        pluralDefinition: '',
        pluralForms: 2,
    };
}

describe.concurrent('@busypeople/lib/time/format', () => {
    describe.concurrent('goTimeToLuxonFormat()', () => {
        it.concurrent('works well', ({ expect }) => {
            expect(goTimeToLuxonFormat('2006-01-02 15:04:05')).toBe(
                'yyyy-MM-dd HH:mm:ss',
            );
            expect(goTimeToLuxonFormat('Monday, 02-Jan-06 15:04:05 MST')).toBe(
                'EEEE, dd-MMM-yy HH:mm:ss z',
            );
            expect(
                goTimeToLuxonFormat('2006-01-02T15:04:05.999999999Z07:00'),
            ).toBe('yyyy-MM-ddTHH:mm:ss.SSSZZ');
            expect(goTimeToLuxonFormat('2006-01-02T15:04:05Z07:00')).toBe(
                'yyyy-MM-ddTHH:mm:ssZZ',
            );
            expect(goTimeToLuxonFormat('2 January 2006')).toBe('d MMMM yyyy');
        });
    });

    describe.concurrent('formatDateTime()', () => {
        it.concurrent(
            'formats a date with a Go format string',
            ({ expect }) => {
                const dt = DateTime.fromISO('1982-04-09T15:30:00', {
                    zone: 'UTC',
                });
                expect(formatDateTime(dt, '2006-01-02')).toBe('1982-04-09');
                expect(formatDateTime(dt, '15:04:05')).toBe('15:30:00');
            },
        );

        it.concurrent('accepts various time values', ({ expect }) => {
            const date = new Date('1982-04-09T15:30:00.000Z');
            expect(formatDateTime(date, '2006-01-02')).toBe('1982-04-09');
            expect(formatDateTime('1982-04-09T15:30:00Z', '2006-01-02')).toBe(
                '1982-04-09',
            );
        });

        it.concurrent('returns N/A for invalid dates', ({ expect }) => {
            expect(formatDateTime('not-a-date', '2006-01-02')).toBe('N/A');
        });
    });

    describe.concurrent('formatDateTimeLocalized()', () => {
        it.concurrent('formats a date using the given locale', ({ expect }) => {
            const dt = DateTime.fromISO('1982-04-09T15:30:00', {
                zone: 'UTC',
            });
            const result = formatDateTimeLocalized(dt, makeLocale('en-US'));
            expect(result).toContain('4/9/1982');
            expect(result).toContain('3:30');
        });

        it.concurrent('respects a different locale', ({ expect }) => {
            const dt = DateTime.fromISO('1982-04-09T15:30:00', {
                zone: 'UTC',
            });
            const result = formatDateTimeLocalized(dt, makeLocale('fr-FR'));
            expect(result).toContain('09/04/1982');
            expect(result).toContain('15:30');
        });

        it.concurrent('returns N/A for invalid dates', ({ expect }) => {
            expect(formatDateTimeLocalized('not-a-date')).toBe('N/A');
        });
    });
});
