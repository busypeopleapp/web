import {
    DEFAULT_CALENDAR_SETTINGS,
    parseCalendarSettings,
} from '@busypeople/lib/calendars/settings';

import { describe, it } from 'vitest';

describe.concurrent('@busypeople/lib/calendars/settings', () => {
    it.concurrent('reads the switch, off by default', ({ expect }) => {
        expect(parseCalendarSettings([])).toEqual(DEFAULT_CALENDAR_SETTINGS);
        expect(
            parseCalendarSettings([
                { key: 'calendars.enabled', kind: 'bool', value: 'true' },
            ]),
        ).toEqual({ enabled: true, freeSlotMinutes: 30, sync: 'available' });
        expect(
            parseCalendarSettings([
                { key: 'calendars.enabled', kind: 'bool', value: 'nope' },
            ]).enabled,
        ).toBe(false);
    });

    it.concurrent(
        'reads the free slot length, 30 minutes by default',
        ({ expect }) => {
            const length = (value: string) =>
                parseCalendarSettings([
                    { key: 'calendars.free_slot_minutes', kind: 'int', value },
                ]).freeSlotMinutes;
            expect(length('45')).toBe(45);
            // Out of bounds or unreadable: the default.
            expect(length('2')).toBe(30);
            expect(length('2000')).toBe(30);
            expect(length('soon')).toBe(30);
        },
    );

    it.concurrent(
        'reads external sync: available, left out by the plan, or turned off',
        ({ expect }) => {
            const sync = (
                value: string,
                available = true,
                reason: null | string = null,
            ) =>
                parseCalendarSettings([
                    {
                        available,
                        key: 'calendars.sync',
                        kind: 'bool',
                        unavailable_reason: reason,
                        value,
                    },
                ]).sync;
            expect(sync('true')).toBe('available');
            expect(sync('false', false, 'plan')).toBe('plan');
            expect(sync('false')).toBe('disabled');
            // No such setting (an older server): available.
            expect(parseCalendarSettings([]).sync).toBe('available');
        },
    );
});
