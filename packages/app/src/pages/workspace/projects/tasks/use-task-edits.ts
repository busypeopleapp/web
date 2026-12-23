import { useRef, useState } from 'react';

import type { Status } from '@busypeople/app/pages/workspace/projects/kanban/rules';
import {
    completesTask,
    type IStatusChange,
    statusChange,
} from '@busypeople/app/pages/workspace/projects/kanban/task-panel-rules';
import { useProjectLabels } from '@busypeople/app/pages/workspace/projects/labels/context';
import { useProjectSprints } from '@busypeople/app/pages/workspace/projects/sprints/context';
import {
    taskFieldError,
    type TaskFields,
} from '@busypeople/app/pages/workspace/projects/tasks/details-schema';
import { sameIds } from '@busypeople/app/pages/workspace/projects/tasks/patch';
import { useAskCompleteParent } from '@busypeople/app/pages/workspace/projects/tasks/use-ask-complete-parent';
import { useOfferCompleteParent } from '@busypeople/app/pages/workspace/projects/tasks/use-offer-complete-parent';
import { describeError } from '@busypeople/lib/error/describe';
import { isNotFoundError } from '@busypeople/lib/error/service.error';
import { itemLabelsOf } from '@busypeople/lib/labels/items';
import type { DateTime } from '@busypeople/lib/time/types';
import type { ProjectsTaskOutput } from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';

const LOGGER = '@busypeople/app/pages/workspace/projects/tasks/use-task-edits';

type Task = ProjectsTaskOutput;

interface IUseTaskEditsOptions {
    /** Called with the task as the server returns it after each change. */
    onChanged: (task: Task) => void;
    /** Its parent was completed too ("Complete #120 too?"). */
    onParentCompleted?: (parent: Task) => void;
    /** The task's parent is completed: not offered again. */
    parentDone?: boolean;
    projectId: string;
    /** Every status of the project: some complete their tasks. */
    statuses: Status[];
    /** The task changed; null while it loads. */
    task: null | Task;
    workspaceId: string;
}

/**
 * A task's properties changed one at a time, each saved at once with the
 * task page's rules (`details-schema`): the board's panel and the task
 * page. A refused value or a failed save is said in `error`.
 */
export function useTaskEdits({
    onChanged,
    onParentCompleted,
    parentDone = false,
    projectId,
    statuses,
    task,
    workspaceId,
}: IUseTaskEditsOptions) {
    const { __ } = useI18N();
    const { projects: api } = useAPI();
    const { getLogger } = useLogger();
    const offerCompleteParent = useOfferCompleteParent();
    const { ask: askCompleteParent, dialog } = useAskCompleteParent();
    const { enabled: sprintsEnabled, reload: reloadSprints } =
        useProjectSprints();
    const { categories: labelCategories, reload: reloadLabels } =
        useProjectLabels();

    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<null | string>(null);
    // The user's last status change, completion, reopening, archiving or
    // unarchiving made here (the activity it recorded), to comment on.
    const [lastChange, setLastChange] = useState<null | {
        activity: string;
        task: string;
    }>(null);
    const keepChange = (changed: Task) => {
        if (changed.activity) {
            setLastChange({ activity: changed.activity, task: changed.id });
        }
    };
    // The labels (value ids) as last edited, shown while they are being
    // saved; null when the task's own labels are up to date.
    const [labelsDraft, setLabelsDraft] = useState<null | string[]>(null);
    // Label saves run one at a time: the latest list waiting for the
    // current save to end, and whether a save is running.
    const pendingLabels = useRef<null | string[]>(null);
    const savingLabels = useRef(false);

    const saveFailed = () => __('Failed to save task.');

    /**
     * Runs one change, then keeps and reports the task the server returns.
     * `failure` gives the message to show, or null when it is shown
     * elsewhere (a form).
     */
    const run = async (
        field: string,
        change: () => Promise<{ data: Task }>,
        failure: (err: unknown) => null | string = saveFailed,
    ): Promise<boolean> => {
        setSaving(true);
        setError(null);
        try {
            const res = await change();
            getLogger(LOGGER).debug('task updated', {
                field,
                projectId,
                taskId: res.data.id,
            });
            onChanged(res.data);
            // Sprint task counts change with the sprint or the state.
            if (sprintsEnabled) reloadSprints();
            return true;
        } catch (err) {
            getLogger(LOGGER).debug('failed to update task', {
                error: describeError(err),
                field,
                projectId,
                taskId: task?.id,
            });
            setError(failure(err));
            return false;
        } finally {
            setSaving(false);
        }
    };

    // Checks a field with the task page's rules before saving it; a problem
    // is said and nothing is sent.
    const rejects = <K extends keyof TaskFields>(
        field: K,
        value: TaskFields[K],
    ): boolean => {
        const message = taskFieldError(field, value);
        if (message) setError(message);
        return !!message;
    };

    const patch = (
        field: string,
        body: Parameters<typeof api.projectsIdTasksTaskIdPatch>[3],
        failure?: (err: unknown) => null | string,
    ) =>
        task
            ? run(
                  field,
                  () =>
                      api.projectsIdTasksTaskIdPatch(
                          workspaceId,
                          projectId,
                          task.id,
                          body,
                      ),
                  failure,
              )
            : Promise.resolve(false);

    const saveDueDate = (date: DateTime | undefined) => {
        if (!task || rejects('dueDate', date ?? null)) return;
        const dueDate = date?.toISO() ?? null;
        if (dueDate === (task.due_date ?? null)) return;
        void patch('due_date', { due_date: dueDate });
    };

    const saveMilestone = (milestone: null | string) => {
        if (!task || milestone === (task.milestone ?? null)) return;
        if (rejects('milestone', milestone)) return;
        void patch('milestone', { milestone });
    };

    const saveSprint = (sprint: null | number) => {
        if (!task || sprint === (task.sprint ?? null)) return;
        if (rejects('sprint', sprint)) return;
        void patch('sprint', { sprint });
    };

    const saveAssignee = (assignee: null | string) => {
        if (!task || assignee === (task.assignee ?? null)) return;
        if (rejects('assignee', assignee)) return;
        void patch('assignee', { assignee });
    };

    // Each change is saved at once (optimistic: the fields show the new
    // list meanwhile, and go back on failure). While a save runs, only the
    // latest list waits.
    const changeLabels = async (next: string[]) => {
        if (!task || rejects('labels', next)) return;
        setLabelsDraft(next);
        pendingLabels.current = next;
        if (savingLabels.current) return;
        savingLabels.current = true;
        let saved = task.labels?.map((l) => l.id) ?? [];
        while (pendingLabels.current) {
            const labels = pendingLabels.current;
            pendingLabels.current = null;
            if (sameIds(labels, saved)) continue;
            const ok = await patch('labels', { labels }, (err) => {
                if (isNotFoundError(err)) {
                    // A value was deleted meanwhile.
                    reloadLabels();
                    return __(
                        'A label no longer exists. The labels were reloaded.',
                    );
                }
                return saveFailed();
            });
            if (!ok) {
                // Back to the task's labels; later edits are dropped too.
                pendingLabels.current = null;
                break;
            }
            saved = labels;
        }
        savingLabels.current = false;
        setLabelsDraft(null);
    };

    // Sends a change of the task's state. An archived task is unarchived
    // first.
    const saveState = async (change: IStatusChange) => {
        if (!task) return;
        const completes = completesTask(task, change, statuses);
        // Open subtasks: "Only #120" or "Complete all 3" ("Close all 3"),
        // asked first.
        let withSubTasks = false;
        if (completes || change.completed || change.closed) {
            const answer = await askCompleteParent(
                task,
                change.closed ? 'close' : 'complete',
            );
            if (answer === null) return;
            withSubTasks = answer;
        }
        void run('status', async () => {
            let res: { data: Task } = { data: task };
            if (task.archived_at) {
                res = await api.projectsIdTasksTaskIdArchivedPut(
                    workspaceId,
                    projectId,
                    task.id,
                    { archived: false },
                );
            }
            // With its subtasks, even when its new status completes it: a
            // status completes the task alone.
            const completed =
                change.completed ?? ((completes && withSubTasks) || undefined);
            if (completed !== undefined) {
                res = await api.projectsIdTasksTaskIdCompletedPut(
                    workspaceId,
                    projectId,
                    task.id,
                    withSubTasks
                        ? { completed: true, with_sub_tasks: true }
                        : { completed },
                );
            }
            if (change.closed !== undefined) {
                res = await api.projectsIdTasksTaskIdClosedPut(
                    workspaceId,
                    projectId,
                    task.id,
                    withSubTasks
                        ? { closed: true, with_sub_tasks: true }
                        : { closed: change.closed },
                );
            }
            if (change.status !== undefined) {
                res = await api.projectsIdTasksTaskIdPatch(
                    workspaceId,
                    projectId,
                    task.id,
                    { status: change.status },
                );
            }
            // A subtask's last open one: "Complete #120 too?".
            if (completes) {
                offerCompleteParent(res.data, {
                    onParentCompleted: onParentCompleted ?? onChanged,
                    parentDone,
                });
            }
            keepChange(res.data);
            return res;
        });
    };

    /**
     * Moves the task to a board column (a status, Todo or Completed), as
     * drag and drop does, or closes it (Closed).
     */
    const saveStatus = (to: string) =>
        task ? saveState(statusChange(task, to, statuses)) : Promise.resolve();

    /**
     * Reopens a completed or closed task, which keeps its status, even one
     * that completes its tasks.
     */
    const reopen = () =>
        task?.closed
            ? saveState({ closed: false })
            : task?.completed_at
              ? saveState({ completed: false })
              : Promise.resolve();

    /** Archives the task, or brings it back. */
    const setArchived = (archived: boolean) => {
        if (!task || archived === !!task.archived_at) return;
        void run('archived', async () => {
            const res = await api.projectsIdTasksTaskIdArchivedPut(
                workspaceId,
                projectId,
                task.id,
                { archived },
            );
            keepChange(res.data);
            return res;
        });
    };

    return {
        /**
         * The activity of the user's last change of the task's state made
         * here, to open a thread on; null when there is none to comment.
         */
        change:
            lastChange && lastChange.task === task?.id
                ? lastChange.activity
                : null,
        changeLabels,
        /** The change was commented on, or the offer given up. */
        clearChange: () => setLastChange(null),
        /** The dialog asking about open subtasks, to render. */
        dialog,
        error,
        reopen,
        run,
        saveAssignee,
        saveDueDate,
        saveFailed,
        saveMilestone,
        saveSprint,
        saveStatus,
        saving,
        setArchived,
        /** The labels shown: as last edited while saving, else the task's. */
        shownLabels: labelsDraft
            ? itemLabelsOf(labelsDraft, labelCategories)
            : (task?.labels ?? []),
    };
}

export type TaskEdits = ReturnType<typeof useTaskEdits>;
