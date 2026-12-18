import React from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/**
 * Whether the signed-in user administers the current workspace. Instance
 * admins do for the app's menus; not for what the server checks on the
 * workspace itself (chats), with `{ instanceAdmins: false }`. False while
 * checking, and when the check fails.
 */
export function useIsWorkspaceAdmin({
    instanceAdmins = true,
}: { instanceAdmins?: boolean } = {}): boolean {
    const { workspace } = useWorkspace();
    const { user } = useAuth();
    const { users: usersAPI } = useAPI();
    const { getLogger } = useLogger();
    const [isWorkspaceAdmin, setIsWorkspaceAdmin] = React.useState(false);

    React.useEffect(() => {
        if (!user || !workspace) {
            setIsWorkspaceAdmin(false);
            return;
        }
        if (user.instance_admin && instanceAdmins) {
            setIsWorkspaceAdmin(true);
            return;
        }
        const controller = new AbortController();
        usersAPI
            .usersUserIdWorkspacesGet(user.id, { signal: controller.signal })
            .then((res) => {
                if (controller.signal.aborted) {
                    return;
                }
                const membership = res.data.memberships.find(
                    (m) => m.id === workspace.id,
                );
                setIsWorkspaceAdmin(membership?.is_admin ?? false);
            })
            .catch((err: unknown) => {
                if (controller.signal.aborted) {
                    return;
                }
                getLogger('@busypeople/app/layouts/use-workspace-admin').warn(
                    'failed to load workspace memberships, admin menu hidden',
                    {
                        userId: user.id,
                        workspaceId: workspace.id,
                        ...describeError(err),
                    },
                );
            });
        return () => {
            controller.abort();
        };
    }, [user, workspace, usersAPI, getLogger, instanceAdmins]);

    return isWorkspaceAdmin;
}
