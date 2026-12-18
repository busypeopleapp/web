import {
    isTransientFailure,
    sessionRetryDelay,
} from '@busypeople/lib/auth/session-check';
import { ResterrorsErrorTypeEnum } from '@busypeople/server/client/api';

import { describe, it } from 'vitest';

/** An axios error answered with `status` and a service error `type`. */
function answered(status: number, type?: ResterrorsErrorTypeEnum) {
    return {
        response: { data: type ? { message: 'msg', type } : '', status },
    };
}

describe.concurrent('@busypeople/lib/auth/session-check', () => {
    describe.concurrent('isTransientFailure()', () => {
        it.concurrent('keeps the session without an answer', ({ expect }) => {
            // Offline, or dropped while the page was frozen (ERR_NETWORK).
            expect(
                isTransientFailure({
                    code: 'ERR_NETWORK',
                    message: 'Network Error',
                }),
            ).toBe(true);
            expect(isTransientFailure(new Error('Network Error'))).toBe(true);
            expect(isTransientFailure(answered(0))).toBe(true);
        });

        it.concurrent(
            'keeps the session on a server error, a timeout or too many requests',
            ({ expect }) => {
                for (const status of [408, 429, 500, 502, 503, 504]) {
                    expect(isTransientFailure(answered(status))).toBe(true);
                }
            },
        );

        it.concurrent('ends the session on an auth error', ({ expect }) => {
            for (const type of [
                ResterrorsErrorTypeEnum.BadAuthentication,
                ResterrorsErrorTypeEnum.SessionWrongWorkspace,
            ]) {
                expect(isTransientFailure(answered(401, type))).toBe(false);
            }
        });

        it.concurrent('ends the session on another refusal', ({ expect }) => {
            expect(isTransientFailure(answered(401))).toBe(false);
            expect(isTransientFailure(answered(404))).toBe(false);
        });
    });

    describe.concurrent('sessionRetryDelay()', () => {
        it.concurrent(
            'waits longer after each failure, up to a minute',
            ({ expect }) => {
                expect(
                    [0, 1, 2, 3, 4, 50].map((n) => sessionRetryDelay(n)),
                ).toEqual([5_000, 15_000, 30_000, 60_000, 60_000, 60_000]);
            },
        );

        it.concurrent('reads a negative count as the first', ({ expect }) => {
            expect(sessionRetryDelay(-1)).toBe(5_000);
        });
    });
});
