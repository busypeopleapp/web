import { useContext, useEffect, useState } from 'react';

import { CurrentProjectContext } from '@busypeople/app/pages/workspace/projects/project-context';
import { describeError } from '@busypeople/lib/error/describe';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useProjectMemberRole, {
    type ProjectRole,
} from '@busypeople/ui/hooks/projects/use-role';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';

/** Result of {@link useProjectAdminStatus}. */
export type ProjectAdminStatus = 'allowed' | 'denied' | 'loading';

export type { ProjectRole } from '@busypeople/ui/hooks/projects/use-role';
export { canEditProjectTasks } from '@busypeople/ui/hooks/projects/use-role';

/**
 * The signed-in user's role in the project (see `ProjectRole`).
 *
 * `loading` while it is being checked, or while the user, workspace or
 * project is not known yet. A failed check counts as `none`.
 *
 * An archived project (the current one) is read-only: everyone counts as
 * `none`, unless `ignoreArchived` asks for the real role (its settings,
 * to unarchive it).
 *
 * In a read-only workspace everyone counts as `none`, archived or not:
 * nothing can be changed, not even to unarchive.
 */
export function useProjectRole(
    projectId: string | undefined,
    { ignoreArchived = false }: { ignoreArchived?: boolean } = {},
): ProjectRole {
    const archived = useProjectArchived(projectId);
    const { readOnly } = useWorkspaceState();
    const role = useProjectMemberRole(projectId);
    if (role === 'loading') return role;
    if (readOnly || (archived && !ignoreArchived)) return 'none';
    return role;
}

/**
 * Whether the project is the current one and archived: read-only for
 * everyone until it's unarchived.
 */
export function useProjectArchived(projectId: string | undefined): boolean {
    const current = useContext(CurrentProjectContext);
    return (
        !!projectId &&
        current?.projectId === projectId &&
        !!current.project.archived_at
    );
}

/**
 * Whether the signed-in user administers the project: a workspace admin or
 * a project admin (not an instance admin by that alone, as on the server).
 *
 * `loading` while it is being checked, or while the user, workspace or
 * project is not known yet. A failed check counts as `denied`.
 */
export function useProjectAdminStatus(
    projectId: string | undefined,
    options?: { ignoreArchived?: boolean },
): ProjectAdminStatus {
    const role = useProjectRole(projectId, options);
    if (role === 'loading') {
        return 'loading';
    }
    return role === 'admin' ? 'allowed' : 'denied';
}

/**
 * Whether the signed-in user administers the project. False while it is
 * being checked: use {@link useProjectAdminStatus} to tell the two apart.
 */
export function useProjectAdmin(projectId: string | undefined): boolean {
    return useProjectAdminStatus(projectId) === 'allowed';
}

/**
 * Whether the signed-in user is an admin of the project itself (not only of
 * the workspace or the instance): false while checking, when the check
 * fails, while the project is archived or the workspace read-only.
 */
export function useIsProjectAdmin(projectId: string | undefined): boolean {
    const archived = useProjectArchived(projectId);
    const { readOnly } = useWorkspaceState();
    const { projects: projectsAPI } = useAPI();
    const { workspace } = useWorkspace();
    const { user } = useAuth();
    const { getLogger } = useLogger();
    const [admin, setAdmin] = useState(false);

    useEffect(() => {
        if (!user || !workspace || !projectId) {
            setAdmin(false);
            return;
        }
        const controller = new AbortController();
        projectsAPI
            .projectsIdMembersGet(
                workspace.id,
                projectId,
                undefined,
                undefined,
                undefined,
                [user.id],
                undefined,
                undefined,
                { signal: controller.signal },
            )
            .then((res) => {
                if (controller.signal.aborted) return;
                setAdmin(
                    !!res.data.list.find((m) => m.user_id === user.id)
                        ?.is_admin,
                );
            })
            .catch((err: unknown) => {
                if (controller.signal.aborted) return;
                getLogger(
                    '@busypeople/app/pages/workspace/projects/use-project-admin:useIsProjectAdmin',
                ).debug('failed to check project admin', {
                    error: describeError(err),
                    projectId,
                });
                setAdmin(false);
            });
        return () => {
            controller.abort();
        };
    }, [getLogger, projectId, projectsAPI, user, workspace]);

    return admin && !archived && !readOnly;
}
