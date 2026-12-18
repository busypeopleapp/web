/**
 * Why a session ended, as the server says it: in a `401 SessionEnded`
 * (`data.end_reason`) or as the close text of a realtime `4401`.
 *
 * - `signed_out`: it signed itself out (from another tab).
 * - `ended_elsewhere`: the user ended it from another session.
 * - `password_changed`: the user changed their password and signed the
 *   other sessions out.
 * - `password_reset`: the user reset their password and signed every
 *   session out.
 * - `ended_by_admin`: an instance admin, or an admin of its workspace,
 *   signed it out.
 * - `account_deactivated`: an instance admin deactivated the account.
 * - `expired`: it expired (realtime only).
 */
export type SessionEndReason =
    | 'account_deactivated'
    | 'ended_by_admin'
    | 'ended_elsewhere'
    | 'expired'
    | 'password_changed'
    | 'password_reset'
    | 'signed_out';

const REASONS: ReadonlySet<string> = new Set<SessionEndReason>([
    'account_deactivated',
    'ended_by_admin',
    'ended_elsewhere',
    'expired',
    'password_changed',
    'password_reset',
    'signed_out',
]);

/**
 * Reads a session's end reason: an empty one is `expired`, an unknown one
 * (a newer server) a plain sign-out (`signed_out`, nothing said).
 *
 * @param text - The reason given, if any.
 */
export function sessionEndReason(
    text: null | string | undefined,
): SessionEndReason {
    if (!text) return 'expired';
    return REASONS.has(text) ? (text as SessionEndReason) : 'signed_out';
}

/** An end reason the sign-in page explains: all but `signed_out`. */
export type ShownEndReason = Exclude<SessionEndReason, 'signed_out'>;

/**
 * What the sign-in page says about a session that ended: nothing when it
 * signed itself out (the user asked for it), else why.
 *
 * @param reason - Why it ended.
 */
export function shownEndReason(
    reason: SessionEndReason,
): ShownEndReason | undefined {
    return reason === 'signed_out' ? undefined : reason;
}
