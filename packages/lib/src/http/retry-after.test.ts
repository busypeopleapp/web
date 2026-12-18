import { getRetryAfter } from '@busypeople/lib/http/retry-after';

import { describe, it } from 'vitest';

const refused = (retryAfter?: string) => ({
    response: {
        headers: retryAfter === undefined ? {} : { 'retry-after': retryAfter },
        status: 429,
    },
});

describe.concurrent('@busypeople/lib/http/retry-after', () => {
    it.concurrent('reads a number of seconds', ({ expect }) => {
        expect(getRetryAfter(refused('120'))).toBe(120);
        expect(getRetryAfter(refused(' 5 '))).toBe(5);
        // Never less than a second.
        expect(getRetryAfter(refused('0'))).toBe(1);
    });

    it.concurrent('reads an HTTP date', ({ expect }) => {
        const now = Date.parse('2026-12-12T10:00:00Z');
        expect(
            getRetryAfter(refused('Sat, 12 Dec 2026 10:01:30 GMT'), now),
        ).toBe(90);
        // Already past: a second.
        expect(
            getRetryAfter(refused('Sat, 12 Dec 2026 09:00:00 GMT'), now),
        ).toBe(1);
    });

    it.concurrent('is null when the answer does not say', ({ expect }) => {
        expect(getRetryAfter(refused())).toBeNull();
        expect(getRetryAfter(refused(''))).toBeNull();
        expect(getRetryAfter(refused('soon'))).toBeNull();
        expect(getRetryAfter(new Error('network'))).toBeNull();
        expect(getRetryAfter(null)).toBeNull();
    });
});
