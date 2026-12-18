import { isInFuture, isInPast, secondsTo } from '@busypeople/lib/time/utils';

import { DateTime } from 'luxon';
import { afterAll, beforeAll, describe, it, vi } from 'vitest';

describe.concurrent('@busypeople/lib/time', () => {
    // A frozen clock: with a real one, "now" is already in the past when a
    // slow runner gets to the comparison.
    beforeAll(() => {
        vi.useFakeTimers({
            now: new Date('2026-01-01T12:00:00Z'),
            toFake: ['Date'],
        });
    });
    afterAll(() => {
        vi.useRealTimers();
    });

    describe.concurrent('isInPast()', () => {
        it.concurrent('works well', ({ expect }) => {
            expect(isInPast(new Date(Date.now() - 10000))).toBe(true);
            expect(isInPast(new Date(Date.now() + 1))).toBe(false);
            expect(isInPast(DateTime.now())).toBe(false);
        });
        it.concurrent('returns false for invalid dates', ({ expect }) => {
            expect(isInPast('hello')).toBe(false);
        });
    });

    describe.concurrent('isInFuture()', () => {
        it.concurrent('works well', ({ expect }) => {
            expect(isInFuture(new Date(Date.now() - 10000))).toBe(false);
            expect(isInFuture(new Date(Date.now() + 1))).toBe(true);
            expect(isInFuture(DateTime.now())).toBe(false);
        });
        it.concurrent('returns false for invalid dates', ({ expect }) => {
            expect(isInFuture('hello')).toBe(false);
        });
    });

    describe.concurrent('secondsTo()', () => {
        it.concurrent('works well', ({ expect }) => {
            expect(secondsTo(new Date(Date.now() - 10000))).toBe(-10);
            expect(secondsTo(new Date(Date.now() + 10000))).toBe(10);
            expect(secondsTo(DateTime.now())).toBe(0);
        });
        it.concurrent('returns 0 for invalid dates', ({ expect }) => {
            expect(secondsTo('hello')).toBe(0);
        });
    });
});
