import { useCallback } from 'react';

import { keepLocale } from '@busypeople/app/pages/admin/workspaces/schema';
import { describeError } from '@busypeople/lib/error/describe';
import type { WorkspacesWorkspaceOutput } from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useLogger from '@busypeople/ui/hooks/logger/use';

/**
 * Reads a workspace again after a change the server refused because the
 * SaaS manages it (its message is already in a toast), and gives it to
 * `onChanged`, to show it as it is, read-only. One that can't be read
 * (deleted: only the list returns those) is given back marked managed.
 *
 * @param onChanged - Given the workspace as it now is.
 */
export default function useRefreshWorkspace(
    onChanged: (workspace: WorkspacesWorkspaceOutput) => void,
) {
    const { workspaces: api } = useAPI();
    const { getLogger } = useLogger();
    return useCallback(
        async (workspace: WorkspacesWorkspaceOutput) => {
            try {
                const { data } = await api.workspacesIdGet(workspace.id);
                onChanged(keepLocale(data, workspace));
            } catch (err) {
                getLogger(
                    '@busypeople/app/pages/admin/workspaces/use-refresh-workspace',
                ).debug('failed to read a workspace again', {
                    id: workspace.id,
                    ...describeError(err),
                });
                onChanged({ ...workspace, managed: true });
            }
        },
        [api, getLogger, onChanged],
    );
}
