import { readForm } from '@busypeople/lib/chats/forms/read';
import { checkForm } from '@busypeople/lib/chats/forms/values';
import {
    needsZone,
    readFormZone,
    readMoment,
    writeMoment,
    zonedValues,
} from '@busypeople/lib/chats/forms/zone';
import { DateTime } from '@busypeople/lib/time/types';

import { describe, expect, it } from 'vitest';

const formWith = (input: object) => {
    const text = { en_US: 'Text' };
    const form = readForm({
        groups: [
            { items: [{ id: 'at', label: text, ...input }] },
            { items: [{ id: 'send', label: text, type: 'submit' }] },
        ],
        title: text,
        version: 1,
    });
    if (!form) throw new Error('not read');
    return form;
};

describe('the time zone of a form', () => {
    it('is the one the server says, UTC when it is unknown here', () => {
        expect(readFormZone('Asia/Tokyo')).toBe('Asia/Tokyo');
        expect(readFormZone('Mars/Olympus')).toBe('UTC');
        expect(readFormZone(undefined)).toBeNull();
    });

    it('is needed for moments, and for today', () => {
        expect(needsZone(formWith({ type: 'datetime' }))).toBe(true);
        expect(
            needsZone(formWith({ rules: { max: 'today' }, type: 'date' })),
        ).toBe(true);
        expect(
            needsZone(formWith({ rules: { min: '2027-01-04' }, type: 'date' })),
        ).toBe(false);
        expect(needsZone(formWith({ type: 'text' }))).toBe(false);
    });

    // One moment, three days: 23:30 on the 3rd, 10:30 on the 4th in UTC,
    // 00:30 on the 5th.
    it.each([
        ['Pacific/Pago_Pago', '2027-01-03'],
        ['UTC', '2027-01-04'],
        ['Pacific/Kiritimati', '2027-01-05'],
    ])('gives today near midnight: %s', (zone, today) => {
        const now = DateTime.fromISO('2027-01-04T10:30:00Z', { zone });
        const broken = (rule: 'max' | 'min', day: DateTime) =>
            checkForm(
                formWith({ rules: { [rule]: 'today' }, type: 'date' }),
                { at: day.toFormat('yyyy-MM-dd') },
                { now },
            ).broken;
        const day = DateTime.fromISO(today, { zone: 'utc' });
        expect(broken('min', day)).toEqual({});
        expect(broken('min', day.minus({ day: 1 }))).toEqual({ at: ['min'] });
        expect(broken('max', day)).toEqual({});
        expect(broken('max', day.plus({ day: 1 }))).toEqual({ at: ['max'] });
    });

    it('writes moments with its offset, in summer and in winter', () => {
        const at = (iso: string, zone: string) =>
            writeMoment(DateTime.fromISO(iso, { zone: 'utc' }), zone);
        expect(at('2027-01-04T14:30:00', 'America/New_York')).toBe(
            '2027-01-04T09:30:00-05:00',
        );
        expect(at('2027-07-05T13:30:00', 'America/New_York')).toBe(
            '2027-07-05T09:30:00-04:00',
        );
        expect(at('2027-07-05T13:30:00', 'UTC')).toBe(
            '2027-07-05T13:30:00+00:00',
        );
    });

    it('reads moments in its own time, whatever their offset', () => {
        const at = readMoment('2027-07-05T15:30:00+02:00', 'America/New_York');
        expect(at?.toFormat('HH:mm')).toBe('09:30');
        expect(readMoment('soon', 'UTC')).toBeNull();
        expect(
            zonedValues(
                formWith({ type: 'datetime' }),
                { at: '2027-07-05T15:30:00+02:00', other: 'kept' },
                'America/New_York',
            ),
        ).toEqual({ at: '2027-07-05T09:30:00-04:00', other: 'kept' });
    });
});
