import * as React from 'react';

import type { Task } from '@busypeople/app/pages/workspace/projects/kanban/rules';
import { useCurrentProject } from '@busypeople/app/pages/workspace/projects/project-context';
import { SUB_TASKS_MAX } from '@busypeople/app/pages/workspace/projects/tasks/list/shared';
import { useOfferCompleteParent } from '@busypeople/app/pages/workspace/projects/tasks/use-offer-complete-parent';
import { describeError } from '@busypeople/lib/error/describe';
import { listProjectTasks } from '@busypeople/lib/projects/list-tasks';
import { ProjectsIdTasksGetOrderEnum } from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

import { toast } from 'sonner';

const LOGGER = '@busypeople/app/pages/workspace/projects/kanban/use-sub-tasks';

interface IUseSubTasksOptions {
    /** The parent completed from the toast, as the server answers it. */
    onParentChanged?: (task: Task) => void;
    /** The parent; null while there is none. */
    task: null | Task;
}

/**
 * A parent's subtasks on the board, as a checklist: the card's popover and
 * the task panel. Nothing is read before `load`; ticking or adding one then
 * keeps the list up to date.
 */
export function useSubTasks({ onParentChanged, task }: IUseSubTasksOptions) {
    const { __ } = useI18N();
    const { projects: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const { projectId } = useCurrentProject();
    const offerCompleteParent = useOfferCompleteParent();
    const workspaceId = workspace?.id ?? '';
    const taskId = task?.id;

    // Kept with their parent: another task's are never shown.
    const [loaded, setLoaded] = React.useState<null | {
        list: Task[];
        parent: string;
    }>(null);
    const [failed, setFailed] = React.useState<null | string>(null);
    // Only the latest read counts.
    const round = React.useRef(0);

    const load = React.useCallback(() => {
        if (!taskId) return;
        const current = ++round.current;
        setFailed(null);
        listProjectTasks(api, workspaceId, projectId, {
            completed: true,
            order: ProjectsIdTasksGetOrderEnum.Position,
            parentTask: taskId,
            range: `items=0-${SUB_TASKS_MAX - 1}`,
        })
            .then((res) => {
                if (current !== round.current) return;
                setLoaded({ list: res.data.list, parent: taskId });
            })
            .catch((err: unknown) => {
                if (current !== round.current) return;
                getLogger(LOGGER).debug('failed to load sub-tasks', {
                    error: describeError(err),
                    projectId,
                    taskId,
                });
                setFailed(taskId);
            });
    }, [api, workspaceId, projectId, taskId, getLogger]);

    const put = (parent: string, sub: Task) =>
        setLoaded((state) => {
            if (state?.parent !== parent) return state;
            const { list } = state;
            return {
                list: list.some((t) => t.id === sub.id)
                    ? list.map((t) => (t.id === sub.id ? sub : t))
                    : [...list, sub],
                parent,
            };
        });

    /** Adds a subtask; a rejection is the caller's to show. */
    const add = async (name: string) => {
        if (!task) return;
        const res = await api.projectsIdTasksPost(workspaceId, projectId, {
            name,
            parent_task: task.id,
        });
        put(task.id, res.data);
    };

    /** Ticks or unticks a subtask; a failure is said in a toast. */
    const toggle = async (sub: Task, done: boolean) => {
        if (!task) return;
        try {
            // A closed one unticked: reopened as closed.
            const res =
                !done && sub.closed
                    ? await api.projectsIdTasksTaskIdClosedPut(
                          workspaceId,
                          projectId,
                          sub.id,
                          { closed: false },
                      )
                    : await api.projectsIdTasksTaskIdCompletedPut(
                          workspaceId,
                          projectId,
                          sub.id,
                          { completed: done },
                      );
            put(task.id, res.data);
            // Its last open one: "Complete #120 too?".
            offerCompleteParent(res.data, {
                onParentCompleted: onParentChanged,
                parentDone: !!task.completed_at,
            });
        } catch (err) {
            getLogger(LOGGER).debug('failed to tick a sub-task', {
                error: describeError(err),
                projectId,
                taskId: sub.id,
            });
            toast.error(__('The subtask could not be updated.'));
        }
    };

    return {
        add,
        error: !!taskId && failed === taskId,
        load,
        /** In their order; undefined until loaded. */
        subTasks: taskId && loaded?.parent === taskId ? loaded.list : undefined,
        toggle,
    };
}
