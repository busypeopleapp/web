import * as React from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import { closedLastSubTask } from '@busypeople/lib/projects/sub-tasks';
import type { ProjectsTaskOutput } from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

import { toast } from 'sonner';

interface IOfferOptions {
    /** The parent completed from the toast, as the server answers it. */
    onParentCompleted?: (parent: ProjectsTaskOutput) => void;
    /** The parent is known to be done already: nothing to offer. */
    parentDone?: boolean;
}

/**
 * After a subtask is completed: when it was its parent's last open one
 * (the answer's `parent` counts tell), the toast offers "Complete #120
 * too?". The parent is never completed without asking.
 */
export function useOfferCompleteParent() {
    const { __ } = useI18N();
    const { projects: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const workspaceId = workspace?.id ?? '';

    return React.useCallback(
        (answer: ProjectsTaskOutput, options: IOfferOptions = {}) => {
            if (options.parentDone || !closedLastSubTask(answer)) return;
            const parent = answer.parent!;
            toast(__('Complete #%d too?', parent.number), {
                action: {
                    label: __('Complete #%d', parent.number),
                    onClick: () => {
                        api.projectsIdTasksTaskIdCompletedPut(
                            workspaceId,
                            answer.project,
                            parent.id,
                            { completed: true },
                        )
                            .then((res) => {
                                options.onParentCompleted?.(res.data);
                                toast.success(
                                    __('#%d completed.', parent.number),
                                );
                            })
                            .catch((err: unknown) => {
                                getLogger(
                                    '@busypeople/app/pages/workspace/projects/tasks/use-offer-complete-parent',
                                ).debug('failed to complete a parent task', {
                                    error: describeError(err),
                                    projectId: answer.project,
                                    taskId: parent.id,
                                });
                                toast.error(
                                    __('The task could not be completed.'),
                                );
                            });
                    },
                },
                description: parent.name,
            });
        },
        [__, api, workspaceId, getLogger],
    );
}
