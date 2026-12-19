import { isNullOrUndefined } from '@busypeople/lib/assertions/empty';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useBPIsReady from '@busypeople/ui/hooks/bp/use-is-ready';
import type {
    Workspace,
    WorkspaceError,
} from '@busypeople/ui/hooks/workspace/context';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';

/** Which pages the app shows. */
export type RouteSet =
    | 'account'
    | 'admin'
    | 'anonymous'
    | 'authenticated'
    | 'loading'
    | 'locked'
    | 'restricted'
    | 'workspaceError';

function getRouteSet(
    ready: boolean,
    session?: unknown,
    instanceAdmin?: boolean,
    workspace?: Workspace,
    workspaceError?: WorkspaceError,
    locked?: boolean,
    restricted?: boolean,
): RouteSet {
    // Checked first: an unresolved workspace never becomes ready.
    if (workspaceError) return 'workspaceError';
    if (!ready) return 'loading';
    if (!session) return 'anonymous';
    // A second factor to add before anything else.
    if (restricted) return 'restricted';
    if (isNullOrUndefined(workspace)) {
        // The instance's address (`admin.<app domain>`): the instance pages
        // for its admins, the account page (workspaces, exports) for
        // everyone else.
        return instanceAdmin ? 'admin' : 'account';
    }
    // Signed in to a locked workspace: one page, nothing else loaded.
    if (locked) return 'locked';
    return 'authenticated';
}

/**
 * Which pages the app shows now: signed out, loading, a locked workspace,
 * a workspace's pages (`authenticated`)…
 */
export function useRouteSet(): RouteSet {
    const { restricted, session, user } = useAuth();
    const ready = useBPIsReady();
    const { error: workspaceError, workspace } = useWorkspace();
    const { locked } = useWorkspaceState();
    return getRouteSet(
        ready,
        session,
        user?.instance_admin,
        workspace,
        workspaceError,
        locked,
        restricted,
    );
}
