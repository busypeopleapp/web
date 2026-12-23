import React from 'react';

import type { ISecretsBackend } from '@busypeople/lib/e2ee/secrets';
import type { HTTPAdapter } from '@busypeople/lib/http/logged-axios';
import type { IWebSocketLike } from '@busypeople/lib/realtime/client';
import type { IRealtimeCursorStore } from '@busypeople/lib/realtime/cursor';
import type {
    SessionsPostOutputSession as Session,
    SessionsPostOutputUser as User,
} from '@busypeople/server/client/api';
import type { SignOutReason } from '@busypeople/ui/hooks/auth/context';
import type { CallVisionLoader } from '@busypeople/ui/lib/call-vision';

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
    /**
     * Confirms it is the user in the system browser
     * (`/app/authorize?intent=reauth…`, where every method of the browser
     * works: security keys, passkeys, providers), then makes the app's own
     * session a recent sign-in (`POST /sessions/reauth` with the code and
     * its verifier). Resolves once it is; rejects when the user gives up or
     * the server can't do it. Absent: the reauth dialog offers only what
     * works in the page.
     */
    reauth?(): Promise<void>;
    /** Asks the platform to refresh the session now. */
    refresh(): Promise<void>;
    /**
     * Starts the sign-in in the system browser (`/app/authorize`, which
     * hands it to desktop, mobile and command line apps, or shows the code
     * out of band); resolves once the browser is open, the session coming
     * later through `subscribe`.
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
 * What happens to the app, as the platform sees it:
 * - `visible`: shown again (the tab, the window or the app back in front);
 * - `hidden`: hidden (another tab, minimized, the app in the background);
 * - `focus`: the user turned to it (the window got the focus);
 * - `resume`: resumed after the system froze it;
 * - `restore`: restored from the back/forward cache;
 * - `online`: the network came back;
 * - `activity`: the user typed, touched it or moved the pointer on it
 *   (a platform may send it at most every few seconds; the page, once a
 *   second);
 * - `leave`: it is going away (closed, navigated off).
 *
 * After `visible`, `resume`, `restore` and `online` the app may have been
 * away: connections and requests made before may be dead.
 */
export type AppStateEvent =
    | 'activity'
    | 'focus'
    | 'hidden'
    | 'leave'
    | 'online'
    | 'restore'
    | 'resume'
    | 'visible';

/**
 * Where the app hears what happens to it (`AppStateEvent`): the page's own
 * events by default. A platform without them (React Native) gives its own,
 * from what its system says (the app in front or not, the network). An
 * event it doesn't know it simply never sends.
 */
export interface IAppState {
    /**
     * Whether the user is on the app now (the window focused).
     *
     * @defaultValue `visible()`.
     */
    focused?(): boolean;
    /**
     * Calls `listener` each time `event` happens. Returns the unsubscribe
     * function.
     */
    on(event: AppStateEvent, listener: () => void): () => void;
    /** Whether the app is shown now. */
    visible(): boolean;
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
    /**
     * Where the app hears that it came back, went away or is used (see
     * `IAppState`); the page's events by default. Given once, for the
     * app's life.
     */
    appState?: IAppState;
    /**
     * The page isn't on the workspace's address (the desktop app's webview,
     * at `wails://localhost`): security keys, passkeys and accounts at
     * providers are added and linked in the system browser, on the
     * workspace's Security page. Said by the platform, never guessed: a
     * webview may have `PublicKeyCredential` and still fail its ceremony.
     */
    authInBrowser?: true;
    /**
     * Finds the person and the face for the camera's effects (a background,
     * centering), in place of MediaPipe in the page: the desktop app's,
     * with the system's own vision. Loaded when an effect is first used;
     * when it fails to load or during a call, MediaPipe takes over. The
     * camera, the composition and WebRTC stay in the page.
     */
    callVision?: CallVisionLoader;
    /** Opens the realtime socket; `new WebSocket(url)` by default. */
    createSocket?: (url: string) => IWebSocketLike;
    /**
     * Hidden makes the user idle at once (the mobile apps: their timers
     * stop in the background, the 5 minutes may never end there). Unset,
     * as for a page, a hidden tab is idle only after 5 minutes without
     * input: the user may be in another window.
     */
    idleWhenHidden?: boolean;
    /**
     * Keeps how far the live changes were followed between two runs of the
     * app, for one that also keeps what it showed (the mobile apps): it
     * then catches up from there. In memory by default: a page that loads
     * reads everything anyway. Given once, for the app's life.
     */
    realtimeCursors?: IRealtimeCursorStore;
    /**
     * The platform tells the server itself when the user is idle (the
     * desktop app, from the system, on the sockets it holds): the page
     * then never sends `presence.idle` and `presence.active`. Unset, the
     * page tells it, from `appState`: idle after 5 minutes without
     * `activity`, back at the next one or when `visible`.
     */
    reportsIdle?: boolean;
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
    /**
     * Shows an error the API answered that the screen doesn't (a workspace
     * turned read-only meanwhile…), in the server's words; a toast
     * (`sonner`) by default.
     */
    showError?: (message: string) => void;
}

const TransportContext = React.createContext<ITransport>({});
TransportContext.displayName = '@busypeople/ui/transport';

export default TransportContext;
