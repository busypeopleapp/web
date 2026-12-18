import type { GuestCallOutput } from '@busypeople/server/client/api';

/** A call, as someone outside the workspace sees it. */
export type IGuestCall = GuestCallOutput;

const SECOND = 1_000;
const MINUTE = 60 * SECOND;

/**
 * How long before a guest's call is read again, out of it: often while
 * someone is waited for, and as it opens.
 */
export function guestCallWait(call: IGuestCall, now: number): number {
    switch (call.state) {
        case 'early': {
            const opens = Date.parse(call.opens_at ?? '') - now + SECOND;
            return Number.isFinite(opens)
                ? Math.min(MINUTE, Math.max(SECOND, opens))
                : MINUTE;
        }
        case 'waiting':
            return 5 * SECOND;
        default:
            return 15 * SECOND;
    }
}
