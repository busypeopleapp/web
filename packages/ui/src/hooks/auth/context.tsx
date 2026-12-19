import React from 'react';

import type { ShownEndReason } from '@busypeople/lib/auth/session-end';
import {
    SessionsPostOutputUser as User,
    SessionsPostOutputSession as Session,
} from '@busypeople/server/client/api';
import defaultValue from '@busypeople/ui/hooks/auth/default';

/**
 * Why the server ended the last session, for the login page to say:
 * `email_domain_not_allowed`, the workspace no longer accepts the user's
 * email domain; `mfa_required`, the session must pass a second factor (an
 * instance admin's, when the instance requires it);
 * `sign_in_method_revoked`, the workspace no longer allows the method the
 * session was opened with (`signOutMethod` names it); or why the session
 * ended (`ended_elsewhere`, `expired`, `password_changed`,
 * `password_reset`: see `SessionEndReason`).
 */
export type SignOutReason =
    | 'email_domain_not_allowed'
    | 'mfa_required'
    | 'sign_in_method_revoked'
    | ShownEndReason;

/**
 * The session as the app holds it: its token only when the page keeps it
 * (the web); a platform that owns the session (`ITransport.session`) never
 * gives it.
 */
export type AuthSession = Omit<Session, 'token'> & { token?: string };

/** A browser trusted to skip the second factor: its token, and until when. */
export interface IDeviceToken {
    expires: string;
    token: string;
}

export interface IAuthValue {
    /**
     * The device token of this browser, trusted to skip the second factor
     * at sign-in on this address (each workspace's address keeps its own).
     * Always undefined when the platform owns the session.
     */
    deviceToken: () => string | undefined;
    /**
     * Ends the current session after the server refused it on another
     * request (`EmailDomainNotAllowed`, `SessionWrongWorkspace`,
     * `SignInMethodRevoked`...): it is cleared here and in the store,
     * without asking the server to revoke it. `reason`, when given, is kept
     * in `signOutReason`, and `method` in `signOutMethod`.
     */
    expire: (reason?: SignOutReason, method?: string) => void;
    /**
     * Log out of current session and delete it.
     */
    logout: () => void;
    /**
     * Is authentification ready.
     */
    ready: boolean;
    /**
     * Reads the session again (GET /sessions): after a second factor was
     * added (which lifts a restriction), or the user confirmed it was them.
     */
    reload: () => Promise<void>;
    /**
     * Restricts the session to adding a second factor, a request having
     * answered `MfaEnrollmentRequired` (an instance admin's, when the
     * instance requires one).
     */
    requireEnrollment: () => void;
    /**
     * The session only serves adding a second factor (its `restricted` is
     * `mfa_enrollment`, or a request answered `MfaEnrollmentRequired`).
     */
    restricted: boolean;
    /**
     * Current session.
     */
    session?: AuthSession;
    /**
     * Set token of session.
     * Do not use null or empty token, it'll throw an error, use logout().
     * Throws when the platform owns the session: sign in with `signIn`.
     *
     * @param token - Token to use.
     * @returns void
     */
    setToken: (token: string) => void;

    /**
     * Whether there is a session: the user is signed in, with or without a
     * token in the page.
     */
    signedIn: boolean;

    /**
     * Starts the sign-in in the system browser, when the platform owns the
     * session (`ITransport.session`); undefined on the web, which signs in
     * on its own pages.
     */
    signIn?: () => Promise<void>;

    /**
     * The sign-in method the workspace no longer allows
     * (`sign_in_method_revoked`): `password`, or a provider's id.
     */
    signOutMethod?: string;

    /**
     * Why the server ended the last session, until the next sign-in.
     */
    signOutReason?: SignOutReason;

    /**
     * Keeps the browser's new device token, the server rotating it at each
     * use (`device` of a sign-in's answer); `null` keeps the current one.
     * Does nothing when the platform owns the session.
     */
    storeDevice: (device: IDeviceToken | null | undefined) => void;

    /**
     * Applies changes to the current user (their own preferences changed
     * here, or in another tab: the `user.updated` frame).
     */
    updateUser: (changes: Partial<User>) => void;

    /**
     * Current user.
     */
    user?: User;
}

const IAuthContext = React.createContext<IAuthValue>(defaultValue);
IAuthContext.displayName = '@busypeople/ui/auth';

export default IAuthContext;

export type { User, Session };
