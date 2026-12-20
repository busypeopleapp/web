import React from 'react';

import {
    isNull,
    isNullOrUndefined,
    isNullOrUndefinedOrEmptyString,
} from '@busypeople/lib/assertions/empty';
import { createDebounce } from '@busypeople/lib/async/debounce';
import { openedSession } from '@busypeople/lib/auth/session';
import {
    isTransientFailure,
    SESSION_CHECK_INTERVAL,
    SESSION_CHECK_STALE,
    SESSION_RESUME_DELAY,
    sessionRefreshDue,
    sessionRetryDelay,
} from '@busypeople/lib/auth/session-check';
import {
    sessionEndReason,
    shownEndReason,
} from '@busypeople/lib/auth/session-end';
import {
    getEndReason,
    getServiceErrorCode,
    isAuthError,
    getErrorMethod,
    isEmailDomainNotAllowedError,
    isMfaRequiredError,
    isServiceError,
    isSessionEndedError,
    isSignInMethodRevokedError,
} from '@busypeople/lib/error/service.error';
import { CLIENT_HEADER } from '@busypeople/lib/http/client-header';
import {
    createLoggedAxios,
    type HTTPAdapter,
} from '@busypeople/lib/http/logged-axios';
import { SessionsApi, SessionsGetOutput } from '@busypeople/server/client/api';
import { Configuration as APIConfiguration } from '@busypeople/server/client/configuration';
import AuthContext, {
    IDeviceToken,
    Session,
    SignOutReason,
    User,
} from '@busypeople/ui/hooks/auth/context';
import SourceProvider from '@busypeople/ui/hooks/auth/source-provider';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useStorage from '@busypeople/ui/hooks/storage/use';
import useTransport from '@busypeople/ui/hooks/transport/use';
import useAppState from '@busypeople/ui/hooks/transport/use-app-state';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { onAppBack } from '@busypeople/ui/lib/app-state';
import { applyTimeZone } from '@busypeople/ui/lib/time-zone';

import { DateTime } from 'luxon';
import { Logger } from 'tslog';

const storeKey = 'authToken';
/** Where this address keeps its browser's device token. */
const deviceKey = 'mfaDeviceToken';

/** How a request on the session failed. */
interface IAuthFailure {
    /** The server refused the session: it is cleared from the store too. */
    authError: boolean;
    /** The method the workspace no longer allows, for `reason`. */
    method?: string;
    /** Why, when the login page has something to say about it. */
    reason?: SignOutReason;
    /**
     * Says nothing about the session (no answer, a server error): it is
     * kept and checked again.
     */
    transient?: boolean;
}

/**
 * What a check of the session found: it is good (`ok`), it could not tell
 * and is asked again (`retry`), or it is over, or was dropped (`stop`).
 */
type CheckResult = 'ok' | 'retry' | 'stop';

// What a refusal of the session means for it.
function authFailure(error: unknown): IAuthFailure {
    return {
        authError: isAuthError(error),
        method: getErrorMethod(error) ?? undefined,
        reason: isSessionEndedError(error)
            ? shownEndReason(sessionEndReason(getEndReason(error)))
            : isEmailDomainNotAllowedError(error)
              ? 'email_domain_not_allowed'
              : isMfaRequiredError(error)
                ? 'mfa_required'
                : isSignInMethodRevokedError(error)
                  ? 'sign_in_method_revoked'
                  : undefined,
        transient: isTransientFailure(error),
    };
}

interface IAPIProviderProps extends React.PropsWithChildren {
    /**
     * What the client is, sent in {@link CLIENT_HEADER} (`web/1.2.3`).
     *
     * @defaultValue Not sent.
     */
    client?: string;
    /**
     * Makes the client of the session's own requests (for stories); the
     * generated one on `serverURL` by default.
     */
    createSessionsApi?: (token: string, signal?: AbortSignal) => SessionsApi;
    /**
     * Base URL of the API server.
     *
     * @defaultValue 'https://api.busypeople.app'
     */
    serverURL?: string;
    /**
     * Whether this tree sets the page's time zone (Luxon's) to the user's:
     * not a workspace's tree that shows no dates, beside the one shown
     * (the desktop app's).
     *
     * @defaultValue true
     */
    setsTimeZone?: boolean;
}

/** Where the session's own requests go, and who makes them. */
interface IServer {
    /** Sends them; the browser's own by default. */
    adapter?: HTTPAdapter;
    client?: string;
    /** Makes their client instead (stories). */
    create?: (token: string, signal?: AbortSignal) => SessionsApi;
    url: string;
}

/**
 * Provides authentification information and methods. The page keeps the
 * session's token in storage, checks and refreshes it (the web), unless the
 * platform owns the session (`ITransport.session`, the desktop app): then
 * it reads the session from there, and the props are not used.
 */
export default function Provider(
    props: React.PropsWithChildren<IAPIProviderProps>,
) {
    const { session: source } = useTransport();
    return source ? (
        <SourceProvider setsTimeZone={props.setsTimeZone} source={source}>
            {props.children}
        </SourceProvider>
    ) : (
        <TokenProvider {...props} />
    );
}

/** The session's token kept in storage, checked and refreshed here. */
function TokenProvider({
    children,
    client,
    createSessionsApi: create,
    serverURL = 'https://api.busypeople.app',
    setsTimeZone = true,
}: React.PropsWithChildren<IAPIProviderProps>) {
    const { adapter } = useTransport();
    const { appState } = useAppState();
    // Its own timers: another workspace's tree in the page has the same.
    const [debounce] = React.useState(createDebounce);
    const server = React.useMemo<IServer>(
        () => ({ adapter, client, create, url: serverURL }),
        [adapter, client, create, serverURL],
    );
    const store = useStorage();
    const { getLogger } = useLogger();
    const { ready: workspaceReady, workspace } = useWorkspace();

    const [ready, setReady] = React.useState(false);
    const [session, setSession] = React.useState<Session | undefined>(
        undefined,
    );
    const [user, setUser] = React.useState<User | undefined>(undefined);
    const [token, setTokenState] = React.useState(
        store.getOrDefault(storeKey, ''),
    );
    const [signOutReason, setSignOutReason] = React.useState<
        SignOutReason | undefined
    >(undefined);
    const [signOutMethod, setSignOutMethod] = React.useState<
        string | undefined
    >(undefined);
    // A request answered MfaEnrollmentRequired: only adding a factor left.
    const [enrollmentRequired, setEnrollmentRequired] = React.useState(false);
    const refreshingRef = React.useRef(false);

    const sessionExpiration = React.useMemo(() => {
        if (isNullOrUndefined(session)) {
            return null;
        }
        const date = DateTime.fromISO(session.expire);

        return date.isValid ? date : null;
    }, [session]);

    // Resets auth state and optionally removes the stored token.
    const clearAuth = React.useCallback(
        (
            logger: Logger<unknown>,
            reason: string,
            clearInStore: boolean,
            signOut?: SignOutReason,
            method?: string,
        ) => {
            logger.info('cleaning authentification context', {
                clearInStore,
                method,
                reason,
                signOut,
            });
            if (signOut) {
                setSignOutReason(signOut);
                setSignOutMethod(method);
            }
            setEnrollmentRequired(false);
            setSession(undefined);
            setUser(undefined);
            setReady(true);
            // applySession sets refreshingRef=true then setToken(same value),
            // which doesn't trigger the effect that would reset the ref. Reset
            // it here so the next setToken (e.g. on the next login) validates.
            refreshingRef.current = false;
            setTokenState('');
            if (clearInStore) {
                store.delete(storeKey);
            }
        },
        [store],
    );

    // Applies a session response to state and persists the token in storage.
    // Sets refreshingRef to prevent the token-check effect from re-validating.
    const applySession = React.useCallback(
        (res: SessionsGetOutput) => {
            const expire = DateTime.fromISO(res.session.expire).diffNow(
                'seconds',
            ).seconds;

            setSession(res.session);
            setUser(res.user);
            refreshingRef.current = true;
            setTokenState(res.session.token);
            setReady(true);
            store.set(storeKey, res.session.token, expire);
        },
        [store],
    );

    // If the session expires in less than 10 minutes, or its token is more
    // than a day old, refreshes the token and applies the new session: a
    // refresh restarts the session's full duration, so a long session lasts
    // while it is used. Otherwise, validates the current token.
    // A failure that says nothing about the session (no answer, a server
    // error) keeps it: the ticker asks again.
    const doCheckOrRefresh = React.useCallback(
        async (
            logger: Logger<unknown>,
            signal: AbortSignal,
        ): Promise<CheckResult> => {
            if (isNull(sessionExpiration)) {
                return 'stop';
            }
            if (signal.aborted) {
                return 'stop';
            }

            if (
                sessionRefreshDue(
                    token,
                    sessionExpiration.diffNow('milliseconds').milliseconds,
                )
            ) {
                const res = await refreshToken(server, token, logger, signal);
                if (signal.aborted) {
                    return 'stop';
                }

                if (isNull(res.data)) {
                    if (res.transient) {
                        logger.debug('refresh failed, will retry');
                        return 'retry';
                    }
                    clearAuth(
                        logger,
                        'refresh failed',
                        res.authError,
                        res.reason,
                        res.method,
                    );
                    return 'stop';
                }

                logger.debug('session refreshed', {
                    expire: res.data.session.expire,
                });
                applySession(res.data);
                return 'ok';
            }
            const check = await checkToken(server, token, logger, signal);
            if (signal.aborted) {
                return 'stop';
            }

            if (!check.valid) {
                if (check.transient) {
                    logger.debug('checking the session failed, will retry');
                    return 'retry';
                }
                clearAuth(
                    logger,
                    'token is no longer valid',
                    check.authError,
                    check.reason,
                    check.method,
                );
                return 'stop';
            }
            return 'ok';
        },
        [applySession, clearAuth, server, token, sessionExpiration],
    );

    // Validates the current token against the API, then checks workspace
    // permissions.
    const validateToken = React.useCallback(
        async (
            logger: Logger<unknown>,
            signal: AbortSignal,
        ): Promise<CheckResult> => {
            if (!workspaceReady) {
                return 'stop';
            }

            const res = await getSession(server, token, logger, signal);
            if (signal.aborted) {
                return 'stop';
            }

            if (isNull(res.data)) {
                // No answer: still loading, asked again.
                if (res.transient) {
                    logger.debug('getting the session failed, will retry');
                    return 'retry';
                }
                clearAuth(
                    logger,
                    'token is invalid',
                    res.authError,
                    res.reason,
                    res.method,
                );
                return 'stop';
            }

            // No workspace context (the instance's address): any user's
            // session, opened outside any workspace (instance admins get the
            // instance pages, the others their account page). In a
            // workspace: the session must belong to it.
            if (
                !isNullOrUndefined(workspace) &&
                (isNullOrUndefinedOrEmptyString(res.data.session.workspace) ||
                    res.data.session.workspace != workspace.id)
            ) {
                clearAuth(logger, 'invalid workspace', true);
                return 'stop';
            }

            logger.info('session established', {
                expire: res.data.session.expire,
                user: res.data.user.id,
                workspace: res.data.session.workspace,
            });
            applySession(res.data);
            return 'ok';
        },
        [applySession, clearAuth, server, token, workspace, workspaceReady],
    );

    // On token change, validate it and establish session.
    // Skips validation when the token change came from a refresh (refreshingRef).
    React.useEffect(() => {
        // Token was updated by a refresh, no need to re-validate.
        if (refreshingRef.current) {
            refreshingRef.current = false;
            return;
        }

        // No token — clear session and mark as ready.
        if (isNullOrUndefinedOrEmptyString(token)) {
            getLogger('@busypeople/ui/hooks/auth:checkToken').debug(
                'no token, anonymous',
            );
            setSession(undefined);
            setUser(undefined);
            setReady(true);
            return;
        }

        const abort = new AbortController();
        const logger = getLogger('@busypeople/ui/hooks/auth:checkToken');
        // Failures in a row that said nothing about the token (offline).
        let failures = 0;

        const check = async () => {
            if ((await validateToken(logger, abort.signal)) === 'retry') {
                debounce(
                    'checkToken',
                    check,
                    sessionRetryDelay(failures++),
                    abort.signal,
                );
            } else {
                failures = 0;
            }
        };
        debounce('checkToken', check, 100, abort.signal);

        // Back online or shown again while retrying: retries now.
        const stopListening = onAppBack(appState, () => {
            if (failures > 0) {
                debounce(
                    'checkToken',
                    check,
                    SESSION_RESUME_DELAY,
                    abort.signal,
                );
            }
        });

        return () => {
            stopListening();
            abort.abort();
        };
    }, [appState, debounce, getLogger, token, validateToken]);

    // While a session is active, checks it every minute (refreshing it near
    // its end). A check that could not tell (no answer, a server error) is
    // asked again sooner, with backoff; a refused session ends the cycle.
    // When the page comes back (shown again, resumed, back online), checks
    // it at once: its timers were frozen, and a check sent before may hang
    // until then and fail.
    React.useEffect(() => {
        if (isNullOrUndefined(session)) {
            return;
        }

        const abort = new AbortController();
        const logger = getLogger('@busypeople/ui/hooks/auth:ticker');
        // Transient failures in a row.
        let failures = 0;
        // The check in flight, and when it started.
        let current: { abort: AbortController; startedAt: number } | null =
            null;

        const schedule = (delay: number) =>
            debounce('ensureToken', run, delay, abort.signal);

        async function run() {
            if (current) {
                // A recent one is let finish; it schedules the next.
                if (Date.now() - current.startedAt < SESSION_CHECK_STALE) {
                    return;
                }
                logger.debug('dropping a stale session check');
                current.abort.abort();
            }
            const mine = {
                abort: new AbortController(),
                startedAt: Date.now(),
            };
            current = mine;
            const onAbort = () => mine.abort.abort();
            abort.signal.addEventListener('abort', onAbort, { once: true });
            const result = await doCheckOrRefresh(logger, mine.abort.signal);
            abort.signal.removeEventListener('abort', onAbort);
            // Dropped for a newer one, or the effect ended.
            if (current !== mine) return;
            current = null;
            if (result === 'ok') {
                failures = 0;
                schedule(SESSION_CHECK_INTERVAL);
            } else if (result === 'retry') {
                const delay = sessionRetryDelay(failures++);
                logger.debug('session check scheduled again', {
                    delayMs: delay,
                    failures,
                });
                schedule(delay);
            }
        }

        schedule(SESSION_CHECK_INTERVAL);
        const stopListening = onAppBack(appState, (type) => {
            logger.debug('page back, checking the session', { type });
            schedule(SESSION_RESUME_DELAY);
        });

        return () => {
            stopListening();
            abort.abort();
        };
    }, [appState, debounce, doCheckOrRefresh, getLogger, session]);

    // tries to delete session on API, then clear auth
    const logout = React.useCallback(() => {
        const abort = new AbortController();
        const logger = getLogger('@busypeople/ui/hooks/auth:logout');

        debounce(
            'logout',
            async () => {
                const revoked = await deleteToken(
                    server,
                    token,
                    logger,
                    abort.signal,
                );
                if (abort.signal.aborted) {
                    return;
                }
                // Sign out locally even when the server could not revoke the
                // session: the user asked to leave.
                clearAuth(
                    logger,
                    revoked
                        ? 'logging out'
                        : 'logging out, server session not revoked',
                    true,
                );
            },
            100,
            abort.signal,
        );

        return () => {
            abort.abort();
        };
    }, [getLogger, debounce, server, token, clearAuth]);

    // The session read again: a lifted restriction, a recent sign-in.
    const reload = React.useCallback(async () => {
        const logger = getLogger('@busypeople/ui/hooks/auth:reload');
        const res = await getSession(server, token, logger);
        if (isNull(res.data)) {
            clearAuth(
                logger,
                'session reload failed',
                res.authError,
                res.reason,
                res.method,
            );
            return;
        }
        logger.debug('session reloaded', {
            restricted: res.data.session.restricted,
        });
        if (!res.data.session.restricted) setEnrollmentRequired(false);
        applySession(res.data);
    }, [applySession, clearAuth, getLogger, server, token]);

    const requireEnrollment = React.useCallback(() => {
        setEnrollmentRequired(true);
    }, []);

    const deviceToken = React.useCallback(
        () => store.get<string>(deviceKey),
        [store],
    );
    const storeDevice = React.useCallback(
        (device: IDeviceToken | null | undefined) => {
            if (!device) return;
            const ttl = DateTime.fromISO(device.expires).diffNow(
                'seconds',
            ).seconds;
            if (ttl > 0) store.set(deviceKey, device.token, ttl);
            else store.delete(deviceKey);
        },
        [store],
    );

    // A sign-in (a new token): the reason the last session ended is said.
    const setToken = React.useCallback((value: string) => {
        if (!isNullOrUndefinedOrEmptyString(value)) {
            setSignOutReason(undefined);
            setSignOutMethod(undefined);
        }
        setTokenState(value);
    }, []);

    const expire = React.useCallback(
        (reason?: SignOutReason, method?: string) => {
            clearAuth(
                getLogger('@busypeople/ui/hooks/auth:expire'),
                'session refused by the server',
                true,
                reason,
                method,
            );
        },
        [clearAuth, getLogger],
    );

    const updateUser = React.useCallback((changes: Partial<User>) => {
        setUser((current) => (current ? { ...current, ...changes } : current));
    }, []);

    // Dates follow the user's time zone (or the device's): set before the
    // children render, so they read it already. Luxon's zone is the page's:
    // only the tree that shows dates sets it.
    if (setsTimeZone) applyTimeZone(user?.time_zone ?? null);

    return (
        <AuthContext.Provider
            value={{
                deviceToken,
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
                signOutMethod,
                signOutReason,
                storeDevice,
                updateUser,
                user,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}

function createSessionsApi(
    server: IServer,
    token: string,
    logger: Logger<unknown>,
    signal?: AbortSignal,
) {
    if (server.create) return server.create(token, signal);
    return new SessionsApi(
        new APIConfiguration({
            baseOptions: {
                headers: {
                    authorization: `Bearer ${token}`,
                    ...(server.client
                        ? { [CLIENT_HEADER]: server.client }
                        : {}),
                },
                signal,
            },
            basePath: server.url.replace(/\/+$/, ''),
        }),
        undefined,
        createLoggedAxios(logger, server.adapter),
    );
}

async function getSession(
    server: IServer,
    token: string,
    logger: Logger<unknown>,
    signal?: AbortSignal,
): Promise<IAuthFailure & { data: SessionsGetOutput | null }> {
    logger.debug('getting session from token');

    return createSessionsApi(server, token, logger, signal)
        .sessionsGet()
        .then((res) => ({ authError: false, data: openedSession(res.data) }))
        .catch((error) => {
            if (!signal?.aborted) {
                logger.debug('invalid token', {
                    type: getServiceErrorCode(error),
                });
            }
            return { ...authFailure(error), data: null };
        });
}

async function refreshToken(
    server: IServer,
    token: string,
    logger: Logger<unknown>,
    signal?: AbortSignal,
): Promise<IAuthFailure & { data: SessionsGetOutput | null }> {
    logger.debug('refreshing token');

    return createSessionsApi(server, token, logger, signal)
        .sessionsRefreshGet()
        .then((res) => ({ authError: false, data: openedSession(res.data) }))
        .catch((error) => {
            if (!signal?.aborted) {
                logger.debug('refresh failed', {
                    type: getServiceErrorCode(error),
                });
            }
            return { ...authFailure(error), data: null };
        });
}

async function checkToken(
    server: IServer,
    token: string,
    logger: Logger<unknown>,
    signal?: AbortSignal,
): Promise<IAuthFailure & { valid: boolean }> {
    logger.trace('checking token');

    return createSessionsApi(server, token, logger, signal)
        .sessionsHead()
        .then(() => ({ authError: false, valid: true }))
        .catch(async (error) => {
            if (signal?.aborted) {
                return { authError: false, valid: false };
            }
            // A HEAD answer has no body: a 401 says the session is refused,
            // not why. Asked again with a GET, which says it.
            if (!isServiceError(error) && isUnauthorized(error)) {
                const res = await getSession(server, token, logger, signal);
                return { ...res, valid: !isNull(res.data) };
            }
            logger.debug('checking session failed', {
                type: getServiceErrorCode(error),
            });
            return { ...authFailure(error), valid: false };
        });
}

// Whether a request failed with a 401.
function isUnauthorized(error: unknown): boolean {
    return (
        (error as { response?: { status?: number } } | null)?.response
            ?.status === 401
    );
}

async function deleteToken(
    server: IServer,
    token: string,
    logger: Logger<unknown>,
    signal?: AbortSignal,
): Promise<boolean> {
    logger.debug('deleting token');

    return createSessionsApi(server, token, logger, signal)
        .sessionsDelete()
        .then(() => true)
        .catch((error) => {
            if (!signal?.aborted) {
                logger.warn('logout request failed, signing out locally', {
                    type: getServiceErrorCode(error),
                });
            }
            return false;
        });
}
