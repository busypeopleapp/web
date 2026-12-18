import * as React from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import {
    getServiceErrorMessage,
    isInvalidRequestError,
    isNotFoundError,
} from '@busypeople/lib/error/service.error';
import type { ProjectsTaskOutput } from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

import { toast } from 'sonner';

/** Where a task goes: under a parent (after a subtask), or top-level. */
export interface IMoveTo {
    /** A subtask of the new parent it goes after; none: first. */
    after?: string;
    /** The new parent; null: a task of its own, first in its column. */
    parentTask: null | string;
}

/**
 * Moves a task under another one, or out of its parent, and says so in a
 * toast. Resolves with the moved task, or null when the server refused
 * (its reason in the toast).
 */
export function useMoveTask() {
    const { __ } = useI18N();
    const { projects: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const workspaceId = workspace?.id ?? '';

    return React.useCallback(
        async (
            task: Pick<ProjectsTaskOutput, 'id' | 'number' | 'project'>,
            to: IMoveTo,
        ): Promise<null | ProjectsTaskOutput> => {
            try {
                const res = await api.projectsIdTasksTaskIdPositionPut(
                    workspaceId,
                    task.project,
                    task.id,
                    to.after
                        ? { after: to.after, parent_task: to.parentTask }
                        : { parent_task: to.parentTask },
                );
                const parent = res.data.parent;
                toast.success(
                    parent
                        ? __(
                              '#%1$d moved under #%2$d.',
                              task.number,
                              parent.number,
                          )
                        : __('#%d is now a task of its own.', task.number),
                );
                return res.data;
            } catch (err) {
                getLogger(
                    '@busypeople/app/pages/workspace/projects/tasks/use-move-task',
                ).debug('failed to move a task', {
                    error: describeError(err),
                    parentTask: to.parentTask,
                    projectId: task.project,
                    taskId: task.id,
                });
                // The server says why, in the user's language (one level
                // only, an archived parent…).
                const reason = isInvalidRequestError(err)
                    ? getServiceErrorMessage(err)
                    : '';
                toast.error(
                    isNotFoundError(err)
                        ? __(
                              '#%d could not be moved: that task no longer exists.',
                              task.number,
                          )
                        : reason
                          ? __(
                                '#%1$d could not be moved: %2$s',
                                task.number,
                                reason,
                            )
                          : __('#%d could not be moved.', task.number),
                );
                return null;
            }
        },
        [__, api, workspaceId, getLogger],
    );
}
