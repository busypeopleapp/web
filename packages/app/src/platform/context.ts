import React from 'react';
import type { createBrowserRouter, RouteObject } from 'react-router';

import type { AppHost } from '@busypeople/lib/domains/hosts';
import type {
    ICallElsewhere,
    ICallRinging,
} from '@busypeople/ui/hooks/calls/context';

/**
 * A call to run elsewhere (see `IPlatform.openCall`): a chat's (`chat`,
 * joined or started), an event's (`event`, the same), or the one ringing
 * (`answer`, its id, with its `chat`) to answer.
 */
export type IPlatformCall = ICallElsewhere;

/**
 * A call ringing for the user (see `IPlatform.ringing`): its chat and its
 * id. Only a chat's calls ring.
 */
export type IPlatformRinging = ICallRinging;

/** A notification of the system, outside the app's window. */
export interface IPlatformNotification {
    body?: string;
    /**
     * The page a click on it opens (a chat, a thread…), from `/`, with its
     * query: the app's window comes to the front there. None: just the
     * window.
     */
    path?: string;
    title: string;
}

/** The router of the app, whatever keeps its location. */
export type AppRouter = ReturnType<typeof createBrowserRouter>;

/**
 * Where the app keeps the user's location: the address of the browser, or
 * the memory. The app makes a router each time its set of routes changes
 * (signed in, signed out…), which opens where the one before was.
 */
export interface IPlatformRouting {
    /**
     * Makes the router of a set of routes, at the current location.
     *
     * @param routes - The routes.
     */
    createRouter: (routes: RouteObject[]) => AppRouter;
    /** The path of the current location, without its query. */
    pathname: () => string;
    /**
     * Changes the current location, for the next router made to open there:
     * the one running doesn't see it. To go to a page, navigate with the
     * router.
     *
     * @param path - The path, with its query or anchor, from `/`.
     */
    replacePath: (path: string) => void;
}

/**
 * What runs the app: the browser, or the desktop app's shell. The pages get
 * from it what differs between the two, and never read the page's address
 * to know which workspace is open.
 */
export interface IPlatform {
    /** The app's domain, workspaces being its subdomains. */
    appDomain: string;
    /**
     * What is open here: a workspace, named by its slug, or the instance's
     * own pages. In a browser the page's address says it.
     */
    host: AppHost;
    /**
     * An address on the instance's own pages (`https://admin.<app domain>`):
     * its admins' pages, and everyone's account page (their workspaces,
     * their exports). Never the bare app domain, which no longer serves the
     * app.
     *
     * @param path - The path, with its query, from `/`.
     */
    instanceURL: (path?: string) => string;
    /** Which platform this is. */
    kind: 'desktop' | 'web';
    /**
     * Leaves what is open here for another address of the app (the account
     * page, once the workspace is gone), with no way back.
     *
     * @param url - The address (see `instanceURL`).
     */
    leave: (url: string) => void;
    /**
     * Shows a notification of the system, when the user allowed them;
     * nothing otherwise.
     */
    notify: (notification: IPlatformNotification) => void;
    /**
     * Runs a call somewhere else than this page (the desktop's call
     * window): joining, starting or answering one opens nothing here. The
     * window renders `WorkspaceRoot` with `CallLayer`, and runs the call
     * itself (its platform gives no `openCall`). Absent: the call runs
     * here, as in a browser.
     */
    openCall?: (call: IPlatformCall) => void;
    /**
     * Sends the user to another site (the setup of an integration…), which
     * sends them back here: in a browser, this tab goes there.
     *
     * @param url - The site's address.
     */
    openExternal: (url: string) => void;
    /**
     * The address of a page of what is open here, to share.
     *
     * @param path - The path, with its query or anchor, from `/`.
     */
    pageURL: (path: string) => string;
    /** Loads the app again: a new version, or after a failure. */
    reload: () => void;
    /**
     * A call started or stopped ringing for the user in this page (null:
     * none rings any more), told once per call. The desktop brings its
     * window forward, on the call's workspace, so the incoming-call dialog
     * is seen. Never told where calls don't ring (`WorkspaceRoot`'s
     * `ring={false}`). Absent: nothing.
     */
    ringing?: (call: IPlatformRinging | null) => void;
    /** Where the user's location is kept. */
    routing: IPlatformRouting;
    /**
     * The count on the app's icon (dock, taskbar), where there is one.
     *
     * @param count - The count; `0` removes it.
     */
    setBadge: (count: number) => void;
    /**
     * The window shows several workspaces (the desktop's: the one shown,
     * the others alive behind it): what rings across them names its
     * workspace, as the incoming-call dialog does. Absent: false, one
     * workspace per window (a browser tab).
     */
    severalWorkspaces?: boolean;
    /** The version running: a git tag, or `dev`. */
    version: string;
    /**
     * An address in a workspace (`https://<slug>.<app domain>`).
     *
     * @param slug - The workspace's slug.
     * @param path - The path, with its query or anchor, from `/`.
     */
    workspaceURL: (slug: string, path?: string) => string;
}

/** The platform running the app; null outside its provider. */
const PlatformContext = React.createContext<IPlatform | null>(null);
PlatformContext.displayName = '@busypeople/app/platform';

export default PlatformContext;
