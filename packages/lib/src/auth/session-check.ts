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

/**
 * A session's token older than this is refreshed at its next check, in ms:
 * each refresh restarts the session's full duration, so a long session
 * (“stay signed in”, the desktop and mobile apps') lasts while it is used, not only
 * from its last sign-in.
 */
export const SESSION_REFRESH_AGE = 24 * 60 * 60_000;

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

/**
 * Whether a session should be refreshed now: it ends within 10 minutes, or
 * its token was issued more than {@link SESSION_REFRESH_AGE} ago (the JWT's
 * `iat`; a token without one is never refreshed for its age).
 *
 * @param token - The session's JWT.
 * @param expiresInMs - How long until the session ends, in ms.
 * @param now - The time, in ms since the epoch.
 */
export function sessionRefreshDue(
    token: string,
    expiresInMs: number,
    now = Date.now(),
): boolean {
    if (expiresInMs < 10 * 60_000) return true;
    const issued = tokenIssuedAt(token);
    return issued !== null && now - issued > SESSION_REFRESH_AGE;
}

/** When a JWT was issued (`iat`), in ms since the epoch; null without one. */
function tokenIssuedAt(token: string): null | number {
    const payload = token.split('.')[1];
    if (!payload) return null;
    try {
        const json = atob(payload.replaceAll('-', '+').replaceAll('_', '/'));
        const iat = (JSON.parse(json) as { iat?: unknown }).iat;
        return typeof iat === 'number' ? iat * 1000 : null;
    } catch {
        return null;
    }
}
