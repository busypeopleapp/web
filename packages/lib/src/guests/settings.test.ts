import {
    DEFAULT_GUEST_SETTINGS,
    parseGuestSettings,
} from '@busypeople/lib/guests/settings';

import { describe, expect, it } from 'vitest';

const enabled = (value: string, rest: object = {}) => ({
    available: true,
    key: 'guests.enabled',
    kind: 'bool' as const,
    value,
    ...rest,
});

describe('parseGuestSettings', () => {
    it('keeps the defaults without the settings', () => {
        expect(parseGuestSettings([])).toEqual(DEFAULT_GUEST_SETTINGS);
    });

    it('tells on from off', () => {
        expect(parseGuestSettings([enabled('true')]).access).toBe('on');
        expect(parseGuestSettings([enabled('false')]).access).toBe('off');
    });

    it('says why it is not available, whatever its value', () => {
        const access = (unavailable_reason: string) =>
            parseGuestSettings([
                enabled('true', { available: false, unavailable_reason }),
            ]).access;
        expect(access('instance')).toBe('instance');
        expect(access('plan')).toBe('plan');
    });

    it('reads the days, a whole number from 1', () => {
        const days = (value: string) =>
            parseGuestSettings([
                { key: 'guests.invitation_days', kind: 'int', value },
            ]).invitationDays;
        expect(days('30')).toBe(30);
        expect(days('0')).toBe(7);
        expect(days('')).toBe(7);
    });
});
