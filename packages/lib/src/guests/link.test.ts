import { isGuestPath, parseGuestLink } from '@busypeople/lib/guests/link';

import { describe, expect, it } from 'vitest';

describe('isGuestPath', () => {
    it('knows the guest pages from the rest of the app', () => {
        expect(isGuestPath('/guest')).toBe(true);
        expect(isGuestPath('/guest/event')).toBe(true);
        expect(isGuestPath('/guests')).toBe(false);
        expect(isGuestPath('/workspace/guests')).toBe(false);
    });
});

describe('parseGuestLink', () => {
    it('reads the token and the answer', () => {
        expect(parseGuestLink('#t=abc-_1&a=yes')).toEqual({
            answer: 'accepted',
            token: 'abc-_1',
        });
        expect(parseGuestLink('#t=abc&a=maybe').answer).toBe('tentative');
        expect(parseGuestLink('#t=abc&a=no').answer).toBe('declined');
    });

    it('reads a link without its token, or with an unknown answer', () => {
        expect(parseGuestLink('')).toEqual({ answer: null, token: null });
        expect(parseGuestLink('#t=&a=toString')).toEqual({
            answer: null,
            token: null,
        });
        expect(parseGuestLink('#t=abc')).toEqual({
            answer: null,
            token: 'abc',
        });
    });
});
