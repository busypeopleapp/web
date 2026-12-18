import { useEffect, useState } from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/**
 * Role of the signed-in user in a project:
 * - `admin`: an active workspace admin or a project admin, as the server
 *   checks it (an instance admin is not one by that alone);
 * - `member`: a project member who is not an admin;
 * - `none`: neither (a public project seen by a workspace member);
 * - `loading`: being checked.
 */
export type ProjectRole = 'admin' | 'loading' | 'member' | 'none';

/** Whether a role edits the project's tasks: admins and members. */
export function canEditProjectTasks(role: ProjectRole): boolean {
    return role === 'admin' || role === 'member';
}

/**
 * The signed-in user's role in a project (see {@link ProjectRole}), as
 * its membership says (whether the project is archived aside).
 *
 * `loading` while it is being checked, or while the user, workspace or
 * project is not known yet. A failed check counts as `none`.
 */
export default function useProjectMemberRole(
    projectId: string | undefined,
): ProjectRole {
    const { projects: projectsAPI, users: usersAPI } = useAPI();
    const { workspace } = useWorkspace();
    const { user } = useAuth();
    const { getLogger } = useLogger();
    const [role, setRole] = useState<ProjectRole>('loading');

    useEffect(() => {
        if (!user || !workspace || !projectId) {
            setRole('loading');
            return;
        }
        // Keep the previous status while checking again: the user object
        // changes on each session refresh, and pages show a skeleton while
        // loading.
        const controller = new AbortController();
        usersAPI
            .usersUserIdWorkspacesGet(user.id, { signal: controller.signal })
            .then((res) => {
                if (controller.signal.aborted) return;
                const wm = res.data.memberships.find(
                    (m) => m.id === workspace.id,
                );
                if (wm?.is_admin) {
                    setRole('admin');
                    return;
                }
                return projectsAPI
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
                    .then((res2) => {
                        if (controller.signal.aborted) return;
                        const pm = res2.data.list.find(
                            (m) => m.user_id === user.id,
                        );
                        setRole(
                            pm ? (pm.is_admin ? 'admin' : 'member') : 'none',
                        );
                    });
            })
            .catch((err: unknown) => {
                if (controller.signal.aborted) return;
                getLogger('@busypeople/ui/hooks/projects/use-role').warn(
                    'failed to check project role, no role',
                    {
                        error: describeError(err),
                        projectId,
                        userId: user.id,
                    },
                );
                setRole('none');
            });
        return () => {
            controller.abort();
        };
    }, [user, workspace, projectId, usersAPI, projectsAPI, getLogger]);

    return role;
}
