import React from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import AuthContext, {
    type AuthSession,
    type SignOutReason,
    type User,
} from '@busypeople/ui/hooks/auth/context';
import useLogger from '@busypeople/ui/hooks/logger/use';
import type {
    ISessionSource,
    ISourceSession,
} from '@busypeople/ui/hooks/transport/context';
import { applyTimeZone } from '@busypeople/ui/lib/time-zone';

/** The session and its user, as the app holds them. */
interface IHeld {
    session: AuthSession;
    user: User;
}

/** The session without its token, should the platform leave it in. */
function withoutToken({ session, user }: ISourceSession): IHeld {
    const held: AuthSession = { ...session };
    delete held.token;
    return { session: held, user };
}

/** What a page calls by mistake when the platform owns the session. */
function setToken(): never {
    throw new Error(
        'setToken: the platform owns the session (ITransport.session), sign in with signIn()',
    );
}

/**
 * The auth provider when the platform owns the session (`ITransport.session`):
 * no token in the page, no storage, no check or refresh of its own. The
 * session comes from the source, read again on each change it reports.
 */
export default function SourceProvider({
    children,
    setsTimeZone = true,
    source,
}: React.PropsWithChildren<{
    /** Whether this tree sets the page's time zone (see `AuthProvider`). */
    setsTimeZone?: boolean;
    source: ISessionSource;
}>) {
    const { getLogger } = useLogger();
    const [ready, setReady] = React.useState(false);
    const [held, setHeld] = React.useState<IHeld | null>(null);
    const [signOutReason, setSignOutReason] = React.useState<
        SignOutReason | undefined
    >(undefined);
    const [signOutMethod, setSignOutMethod] = React.useState<
        string | undefined
    >(undefined);
    // A request answered MfaEnrollmentRequired: only adding a factor left.
    const [enrollmentRequired, setEnrollmentRequired] = React.useState(false);
    // The reads in order: one answering after a newer one, or after the
    // session was dropped here, is ignored.
    const reads = React.useRef(0);

    // Drops the session here, the source told already (or about to be).
    const drop = React.useCallback(() => {
        reads.current++;
        setHeld(null);
        setEnrollmentRequired(false);
        setReady(true);
    }, []);

    // Reads the session from the source. A failure keeps what was there:
    // it says nothing about the session.
    const load = React.useCallback(async (): Promise<IHeld | null> => {
        const read = ++reads.current;
        const logger = getLogger('@busypeople/ui/hooks/auth:source');
        let next: IHeld | null;
        try {
            const current = await source.current();
            next = current ? withoutToken(current) : null;
        } catch (error) {
            logger.warn('reading the session failed', describeError(error));
            if (read === reads.current) setReady(true);
            return null;
        }
        if (read !== reads.current) return null;
        logger.debug(next ? 'session read' : 'no session', {
            user: next?.user.id,
            workspace: next?.session.workspace,
        });
        // Signed in (again): the reason the last session ended is said
        // no more.
        if (next) {
            setSignOutReason(undefined);
            setSignOutMethod(undefined);
        } else {
            setEnrollmentRequired(false);
        }
        setHeld(next);
        setReady(true);
        return next;
    }, [getLogger, source]);

    React.useEffect(() => {
        void load();
        return source.subscribe(() => void load());
    }, [load, source]);

    const logout = React.useCallback(() => {
        const logger = getLogger('@busypeople/ui/hooks/auth:logout');
        void source
            .signOut()
            .catch((error: unknown) =>
                logger.warn(
                    'signing out failed, signing out locally',
                    describeError(error),
                ),
            )
            // Signed out here even when the platform failed: the user asked
            // to leave.
            .finally(drop);
    }, [drop, getLogger, source]);

    const expire = React.useCallback(
        (reason?: SignOutReason, method?: string) => {
            getLogger('@busypeople/ui/hooks/auth:expire').info(
                'session refused by the server',
                { method, reason },
            );
            if (reason) {
                setSignOutReason(reason);
                setSignOutMethod(method);
            }
            drop();
            source.expire(reason, method);
        },
        [drop, getLogger, source],
    );

    // The session read again: a lifted restriction, a recent sign-in.
    const reload = React.useCallback(async () => {
        const next = await load();
        if (next && !next.session.restricted) setEnrollmentRequired(false);
    }, [load]);

    const requireEnrollment = React.useCallback(() => {
        setEnrollmentRequired(true);
    }, []);

    const signIn = React.useCallback(() => source.signIn(), [source]);

    const updateUser = React.useCallback((changes: Partial<User>) => {
        setHeld((current) =>
            current
                ? { ...current, user: { ...current.user, ...changes } }
                : current,
        );
    }, []);

    const session = held?.session;
    const user = held?.user;

    // Dates follow the user's time zone (or the device's): set before the
    // children render, so they read it already. Luxon's zone is the page's:
    // only the tree that shows dates sets it.
    if (setsTimeZone) applyTimeZone(user?.time_zone ?? null);

    return (
        <AuthContext.Provider
            value={{
                // No trusted browser: the second factor is passed in the
                // system browser.
                deviceToken: () => undefined,
                expire,
                logout,
                ready,
                reload,
                requireEnrollment,
                restricted:
                    !!session &&
                    (enrollmentRequired ||
                        session.restricted === 'mfa_enrollment'),
                session,
                setToken,
                signedIn: !!session,
                signIn,
                signOutMethod,
                signOutReason,
                storeDevice: () => undefined,
                updateUser,
                user,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}
