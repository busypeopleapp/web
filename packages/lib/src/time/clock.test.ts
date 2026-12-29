import {
    formatClock,
    hasMeridiem,
    isWholeClock,
    parseClock,
    shiftClock,
} from '@busypeople/lib/time/clock';

import { describe, expect, it } from 'vitest';

describe('formatClock', () => {
    it('follows the language', () => {
        expect(formatClock('18:15', 'fr-FR')).toBe('18:15');
        expect(formatClock('18:15', 'en-US')).toBe('6:15 PM');
        expect(formatClock('00:00', 'fr-FR')).toBe('00:00');
        expect(formatClock('00:00', 'en-US')).toBe('12:00 AM');
        expect(formatClock('18:15:09', 'fr-FR', true)).toBe('18:15:09');
    });

    it('is empty without a time', () => {
        expect(formatClock('', 'fr-FR')).toBe('');
        expect(formatClock('nope', 'fr-FR')).toBe('');
    });

    it('is read back as it was', () => {
        for (const time of ['00:00', '00:30', '09:05', '12:00', '23:59']) {
            for (const code of ['fr-FR', 'en-US']) {
                expect(parseClock(formatClock(time, code))).toBe(time);
            }
        }
    });
});

describe('hasMeridiem', () => {
    it('knows the languages with AM and PM', () => {
        expect(hasMeridiem('en-US')).toBe(true);
        expect(hasMeridiem('fr-FR')).toBe(false);
    });
});

describe('parseClock', () => {
    it.each([
        ['18:15', '18:15'],
        ['18h15', '18:15'],
        ['18 h 15', '18:15'],
        ['18h', '18:00'],
        ['1815', '18:15'],
        ['915', '09:15'],
        ['9', '09:00'],
        ['6:15 PM', '18:15'],
        ['6:15 p.m.', '18:15'],
        ['6pm', '18:00'],
        ['12 am', '00:00'],
        ['12:30 pm', '12:30'],
        ['18:15 PM', '18:15'],
    ])('reads %s', (text, time) => {
        expect(parseClock(text)).toBe(time);
    });

    it.each(['', 'abc', '24:00', '12:60', '18 am', '0 pm', '12345', '6:15 x'])(
        'refuses "%s"',
        (text) => {
            expect(parseClock(text)).toBeNull();
        },
    );

    it('keeps the seconds when asked', () => {
        expect(parseClock('18:15:09', true)).toBe('18:15:09');
        expect(parseClock('6:15:09 PM', true)).toBe('18:15:09');
        expect(parseClock('18:15', true)).toBe('18:15:00');
    });
});

describe('isWholeClock', () => {
    it('waits for the minutes', () => {
        expect(['1', '18', '18:', '18:1'].some(isWholeClock)).toBe(false);
        expect(['18:15', '18h15', '1815', '6:15 P'].every(isWholeClock)).toBe(
            true,
        );
    });
});

describe('shiftClock', () => {
    it('goes around midnight', () => {
        expect(shiftClock('23:59', 60)).toBe('00:00');
        expect(shiftClock('00:15', -3600)).toBe('23:15');
        expect(shiftClock('10:00:59', 1, true)).toBe('10:01:00');
    });
});
