import React from 'react';

import type { WorkspaceState } from '@busypeople/lib/workspaces/state';
import {
    WorkspacesWorkspaceOutput as Workspace,
    WorkspacesWorkspaceBySlugOutputSignIn as WorkspaceSignIn,
} from '@busypeople/server/client/api';
import defaultValue from '@busypeople/ui/hooks/workspace/default';

/**
 * Why there is no workspace for this host:
 * - `not-found`: the host is not under the app domain, or no workspace has
 *   this slug.
 * - `unavailable`: the lookup failed for another reason (network, server).
 * - `gone`: the workspace was open, then went away (deleted, or the user
 *   removed from it): it is no longer available.
 * - `erased`: the user's data was erased from it (by them, here or in
 *   another tab, or by an instance admin): they left it for good.
 */
export type WorkspaceError = 'erased' | 'gone' | 'not-found' | 'unavailable';

export interface IWorkspaceValue {
    /**
     * The app's domain, workspaces being its subdomains; absent outside the
     * app (stories).
     */
    appDomain?: string;
    /**
     * Set when the host names a workspace that could not be resolved. The
     * lookup is over, but `ready` stays `false`: nothing that needs a
     * workspace should start.
     */
    error?: WorkspaceError;
    /**
     * Leaves the open workspace at once, for `reason` (`erased`: the user's
     * data was erased from it): nothing of it is loaded any more, its page
     * says why. Absent outside the provider (stories).
     */
    leave?: (reason: 'erased' | 'gone') => void;
    /**
     * Is workspace ready.
     */
    ready: boolean;
    /**
     * Looks the open workspace up again, when something hints it went away
     * (a `404` or `403` on a request made in it, a realtime `4403`): by its
     * slug (deleted), then through `isMember`, a request any member may make
     * (removed: it is refused). Gone: `error` becomes `gone`. Checks at most
     * once every few seconds. Absent outside the provider (stories).
     */
    recheck?: (isMember?: () => Promise<unknown>) => void;
    /**
     * Reads the open workspace again (its state, after missed realtime
     * frames). Absent outside the provider (stories).
     */
    refresh?: () => void;
    /**
     * Changes the open workspace's state, as a `workspace.state` frame or a
     * refusal told it. Absent outside the provider (stories).
     */
    setState?: (state: WorkspaceState) => void;
    /**
     * How to sign in to the open workspace (its login page's methods, in
     * display order); absent without a workspace (the instance's address
     * signs in with a password only) and outside the provider (stories).
     */
    signIn?: WorkspaceSignIn;
    /**
     * What members may do in the open workspace; `active` when absent (no
     * workspace, stories). Read it with `useWorkspaceState`.
     */
    state?: WorkspaceState;
    /**
     * Replaces the current workspace with the one the server returned after
     * a change (its name, its description): the app shows it at once.
     * Absent outside the provider (stories).
     */
    updateWorkspace?: (workspace: Workspace) => void;
    /**
     * Current workspace.
     */
    workspace?: Workspace;
}

const IWorkspaceContext = React.createContext<IWorkspaceValue>(defaultValue);
IWorkspaceContext.displayName = '@busypeople/ui/workspace';

export default IWorkspaceContext;

export type { Workspace, WorkspaceSignIn };
