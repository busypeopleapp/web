import * as React from 'react';

import { rangeTotal } from '@busypeople/lib/documents/widgets';
import { describeError } from '@busypeople/lib/error/describe';
import { listProjectTasks } from '@busypeople/lib/projects/list-tasks';
import { openSubTaskCount } from '@busypeople/lib/projects/sub-tasks';
import {
    ProjectsIdTasksGetOrderEnum,
    type ProjectsTaskOutput,
} from '@busypeople/server/client/api';
import {
    CompleteParentDialog,
    type ICompleteParent,
} from '@busypeople/ui/components/complete-parent-dialog';
import useAPI from '@busypeople/ui/hooks/api/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/** Open subtasks named in the question for one task. */
const LISTED = 5;

/** What is asked about: completing or closing. */
type Action = 'close' | 'complete';

interface IAsking {
    action: Action;
    count: number;
    parents: ICompleteParent[];
    resolve: (withSubTasks: boolean | null) => void;
}

const parentOf = (task: ProjectsTaskOutput): ICompleteParent => ({
    id: task.id,
    name: task.name,
    number: task.number,
    openCount: openSubTaskCount(task),
});

/**
 * Before completing (or closing) a task whose subtasks are still open, asks
 * "Only #120" or "Complete all 3" ("Close all 3"). Each ask resolves with
 * `with_sub_tasks` to send, or null when the question was closed: then
 * nothing is completed. A task
 * without open subtasks, or a subtask, resolves with false at once.
 * Render `dialog` once in the page.
 */
export function useAskCompleteParent() {
    const { projects: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const workspaceId = workspace?.id ?? '';
    const [asking, setAsking] = React.useState<IAsking | null>(null);
    const [open, setOpen] = React.useState(false);

    const show = React.useCallback(
        (parents: ICompleteParent[], count: number, action: Action) =>
            new Promise<boolean | null>((resolve) => {
                setAsking({ action, count, parents, resolve });
                setOpen(true);
            }),
        [],
    );

    /** One task: its open subtasks are read again, and listed. */
    const ask = React.useCallback(
        async (
            task: ProjectsTaskOutput,
            action: Action = 'complete',
        ): Promise<boolean | null> => {
            if (task.parent_task || openSubTaskCount(task) === 0) return false;
            const parent = parentOf(task);
            try {
                const res = await listProjectTasks(
                    api,
                    workspaceId,
                    task.project,
                    {
                        order: ProjectsIdTasksGetOrderEnum.Position,
                        parentTask: task.id,
                        range: `items=0-${LISTED - 1}`,
                    },
                );
                parent.openSubTasks = res.data.list;
                parent.openCount = rangeTotal(
                    res.headers,
                    res.data.list.length,
                );
                // Completed meanwhile: nothing left to ask about.
                if (parent.openCount === 0) return false;
            } catch (err) {
                // Asked from the counts alone, without the names.
                getLogger(
                    '@busypeople/app/pages/workspace/projects/tasks/use-ask-complete-parent',
                ).debug('failed to list open sub-tasks', {
                    error: describeError(err),
                    projectId: task.project,
                    taskId: task.id,
                });
            }
            return show([parent], 1, action);
        },
        [api, workspaceId, getLogger, show],
    );

    /**
     * Several tasks completed together (`count` in all): asked once, from
     * the counts, when any has open subtasks.
     */
    const askMany = React.useCallback(
        (
            tasks: ProjectsTaskOutput[],
            count: number,
            action: Action = 'complete',
        ) => {
            const parents = tasks
                .filter((t) => !t.parent_task && openSubTaskCount(t) > 0)
                .map(parentOf);
            if (parents.length === 0) return Promise.resolve(false);
            return show(parents, Math.max(count, parents.length), action);
        },
        [show],
    );

    // Always rendered: opening it then changes `open`, which gives the
    // focus back to the page's button once it closes.
    const dialog = (
        <CompleteParentDialog
            action={asking?.action}
            count={asking?.count}
            open={open}
            parents={asking?.parents ?? []}
            onChoose={(withSubTasks) => asking?.resolve(withSubTasks)}
            onOpenChange={(next) => {
                setOpen(next);
                if (!next) {
                    // Closed without an answer: nothing is completed.
                    // A no-op once onChoose has resolved it.
                    asking?.resolve(null);
                }
            }}
        />
    );

    return { ask, askMany, dialog };
}
