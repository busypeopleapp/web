import React from 'react';

import type { ISecretsBackend } from '@busypeople/lib/e2ee/secrets';
import type { HTTPAdapter } from '@busypeople/lib/http/logged-axios';
import type { IWebSocketLike } from '@busypeople/lib/realtime/client';
import type {
    SessionsPostOutputSession as Session,
    SessionsPostOutputUser as User,
} from '@busypeople/server/client/api';
import type { SignOutReason } from '@busypeople/ui/hooks/auth/context';

/** A session the platform holds: everything but its token. */
export interface ISourceSession {
    session: Omit<Session, 'token'>;
    user: User;
}

/**
 * A session the platform owns (the desktop app keeps it in the OS
 * keychain): the page never holds its token. The platform signs in (in
 * the system browser), refreshes and revokes it, and its `adapter` adds
 * the token to every request. The auth provider then keeps no token, runs
 * no check or refresh of its own and reads the session from here.
 */
export interface ISessionSource {
    /**
     * The session as the server sees it now, without its token, or null
     * when signed out. Called on start, on each change `subscribe` reports,
     * and when the app reads the session again (`reload`).
     */
    current(): Promise<ISourceSession | null>;
    /**
     * Forgets the session at once, without asking the server (it refused
     * the session on a request: ended, wrong workspace, method revoked...):
     * `current()` answers null from then on. `reason` and `method` are the
     * ones the login page shows.
     */
    expire(reason?: SignOutReason, method?: string): void;
    /** Asks the platform to refresh the session now. */
    refresh(): Promise<void>;
    /**
     * Starts the sign-in in the system browser (`/app/authorize`); resolves
     * once the browser is open, the session coming later through
     * `subscribe`.
     */
    signIn(): Promise<void>;
    /** Revokes the session on the server and forgets it. */
    signOut(): Promise<void>;
    /**
     * Calls `listener` when the platform changed the session (signed in,
     * refreshed, signed out, expired). Returns the unsubscribe function.
     */
    subscribe(listener: () => void): () => void;
}

/**
 * How the app reaches the server: the browser's own means by default. The
 * desktop app gives its own, to send through its native side.
 */
export interface ITransport {
    /**
     * Sends every request to the API. Like axios' own adapters, it honors
     * the request's `signal` and rejects with an `AxiosError` holding the
     * response on a 4xx or 5xx: what the app shows depends on it.
     */
    adapter?: HTTPAdapter;
    /** Opens the realtime socket; `new WebSocket(url)` by default. */
    createSocket?: (url: string) => IWebSocketLike;
    /**
     * Where the end-to-end encryption secrets are kept; the key vault on
     * the app domain by default. The desktop app gives its own. Given once,
     * for the app's life. It gets the records as they are: it must encrypt
     * what it stores, as the vault does.
     */
    secrets?: ISecretsBackend;
    /**
     * The platform owns the session (see `ISessionSource`); the page keeps
     * its own token in storage by default. Given once, for the app's life.
     */
    session?: ISessionSource;
}

const TransportContext = React.createContext<ITransport>({});
TransportContext.displayName = '@busypeople/ui/transport';

export default TransportContext;
