import type {
    SessionsGetOutput,
    SessionsPostOutput,
} from '@busypeople/server/client/api';

/**
 * The session a sign-in's answer opened, with its user; `null` when it
 * asks for a second factor first (`mfa`).
 *
 * @param res - The answer of POST /sessions, /sessions/mfa, GET /sessions
 * or a refresh.
 */
export function openedSession(
    res: SessionsPostOutput,
): null | SessionsGetOutput {
    return res.session && res.user
        ? { session: res.session, user: res.user }
        : null;
}
