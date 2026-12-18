import {
    dayOf,
    lengthParts,
    slotLength,
    zoneGap,
    zonePlace,
} from '@busypeople/lib/time/availability';

import { DateTime } from 'luxon';
import { describe, it } from 'vitest';

describe.concurrent('@busypeople/lib/time/availability', () => {
    it.concurrent('reads typed lengths by steps of 5', ({ expect }) => {
        expect(slotLength('45')).toBe(45);
        expect(slotLength('47')).toBe(45);
        expect(slotLength('48')).toBe(50);
        expect(slotLength('1')).toBe(5);
        expect(slotLength('5000')).toBe(1440);
        expect(slotLength('')).toBeNull();
        expect(slotLength('soon')).toBeNull();
    });

    it.concurrent('splits lengths into hours and minutes', ({ expect }) => {
        expect(lengthParts(90)).toEqual({ hours: 1, minutes: 30 });
        expect(lengthParts(30)).toEqual({ hours: 0, minutes: 30 });
        expect(lengthParts(120)).toEqual({ hours: 2, minutes: 0 });
    });

    it.concurrent('measures the gap between time zones', ({ expect }) => {
        // Winter: London is an hour behind Paris, Kolkata 4 h 30 ahead.
        const winter = DateTime.fromISO('2026-12-01T12:00:00Z');
        expect(zoneGap('Europe/London', 'Europe/Paris', winter)).toBe(-60);
        expect(zoneGap('Asia/Kolkata', 'Europe/Paris', winter)).toBe(270);
        expect(zoneGap('Europe/Berlin', 'Europe/Paris', winter)).toBe(0);
        expect(zoneGap('Nowhere/Land', 'Europe/Paris', winter)).toBeNull();
    });

    it.concurrent('names a zone by its place', ({ expect }) => {
        expect(zonePlace('America/New_York')).toBe('New York');
        expect(zonePlace('UTC')).toBe('UTC');
    });

    it.concurrent('tells today and tomorrow apart', ({ expect }) => {
        const now = DateTime.fromISO('2026-12-01T22:00:00Z');
        const zone = 'Europe/Paris';
        expect(dayOf(DateTime.fromISO('2026-12-01T22:30:00Z'), zone, now)).toBe(
            'today',
        );
        // After midnight in Paris: tomorrow there.
        expect(dayOf(DateTime.fromISO('2026-12-01T23:30:00Z'), zone, now)).toBe(
            'tomorrow',
        );
        expect(dayOf(DateTime.fromISO('2026-12-04T09:00:00Z'), zone, now)).toBe(
            'later',
        );
    });
});
