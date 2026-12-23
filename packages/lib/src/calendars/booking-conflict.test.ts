import { isBookingConflict } from '@busypeople/lib/calendars/booking-conflict';

import { describe, expect, it } from 'vitest';

/** The server's answer to a double booking (409), in a language. */
const conflict = (message: string, detail: string) => ({
    response: {
        data: { details: [detail], message, type: 'Conflict' },
        status: 409,
    },
});
const english = conflict(
    'Created resource would be in conflict with other resource',
    'this calendar already has a busy event at that time',
);
const french = conflict(
    'La ressource créée entrerait en conflit avec une ressource existante',
    'ce calendrier a déjà un événement occupé à ce moment-là',
);

describe('isBookingConflict', () => {
    it('recognizes a double booking, whatever the language', () => {
        expect(isBookingConflict(english, { no_overlap: true })).toBe(true);
        expect(isBookingConflict(french, { no_overlap: true })).toBe(true);
    });

    it('leaves the conflicts of calendars that take double bookings', () => {
        expect(isBookingConflict(english, { no_overlap: false })).toBe(false);
        expect(isBookingConflict(english, undefined)).toBe(false);
    });

    it('leaves the other errors', () => {
        const forbidden = {
            response: {
                data: { message: 'Forbidden', type: 'Forbidden' },
                status: 403,
            },
        };
        expect(isBookingConflict(forbidden, { no_overlap: true })).toBe(false);
        expect(isBookingConflict(new Error('x'), { no_overlap: true })).toBe(
            false,
        );
    });
});
