import { isAuthError } from '@busypeople/lib/error/service.error';

/** Time between two checks of a working session, in ms. */
export const SESSION_CHECK_INTERVAL = 60_000;

/**
 * Wait before checking the session when the page comes back (shown again,
 * resumed, back online), in ms: the network may take a moment to return.
 */
export const SESSION_RESUME_DELAY = 1_000;

/**
 * A check in flight for this long when the page comes back is dropped and
 * sent again, in ms: requests sent before the page froze hang until it
 * resumes, then fail.
 */
export const SESSION_CHECK_STALE = 10_000;

/** Waits before checking again after a transient failure, in ms. */
const RETRY_DELAYS = [5_000, 15_000, 30_000, 60_000];

/**
 * How long to wait before checking the session again after `failures`
 * transient failures in a row (0 for the first): 5 s, 15 s, 30 s, then
 * every minute.
 */
export function sessionRetryDelay(failures: number): number {
    return RETRY_DELAYS[
        Math.min(Math.max(0, failures), RETRY_DELAYS.length - 1)
    ]!;
}

/**
 * Whether a failed session request says nothing about the session: no
 * answer (offline, a request dropped while the page was frozen, a timeout),
 * a server error, or too many requests. The session is kept and checked
 * again; only an answer refusing it ends it.
 *
 * @param error - The error of the request.
 */
export function isTransientFailure(error: unknown): boolean {
    if (isAuthError(error)) return false;
    const status = (error as { response?: { status?: number } } | null)
        ?.response?.status;
    return (
        status === undefined ||
        status === 0 ||
        status === 408 ||
        status === 429 ||
        status >= 500
    );
}
