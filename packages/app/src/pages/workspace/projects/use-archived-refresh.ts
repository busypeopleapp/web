import { useContext } from 'react';

import { CurrentProjectContext } from '@busypeople/app/pages/workspace/projects/project-context';
import { describeError } from '@busypeople/lib/error/describe';
import { isProjectArchivedError } from '@busypeople/lib/error/service.error';
import useAPI from '@busypeople/ui/hooks/api/use';
import useLogger from '@busypeople/ui/hooks/logger/use';

/**
 * Wraps a write to the current project: refused because the project was
 * archived meanwhile (`409 ProjectArchived`), the project is read again,
 * so the page shows it read-only. The error goes on as it was.
 *
 * @param workspaceId - The project's workspace.
 */
export function useArchivedRefresh(workspaceId: string) {
    const current = useContext(CurrentProjectContext);
    const { projects: api } = useAPI();
    const { getLogger } = useLogger();

    return async <T>(write: Promise<T>): Promise<T> => {
        try {
            return await write;
        } catch (err) {
            if (current && isProjectArchivedError(err)) {
                api.projectsIdGet(workspaceId, current.projectId)
                    .then((res) => current.setProject(res.data))
                    .catch((readErr: unknown) =>
                        getLogger(
                            '@busypeople/app/pages/workspace/projects/use-archived-refresh',
                        ).debug(
                            'failed to read the archived project again',
                            describeError(readErr),
                        ),
                    );
            }
            throw err;
        }
    };
}
