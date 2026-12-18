/** What the subtask helpers read of a task. */
export interface ISubTaskLike {
    archived_at?: null | string;
    /** Closed: done without being completed (`completed_at` is set too). */
    closed?: boolean;
    completed_at?: null | string;
}

/** A subtask is done once completed (or closed) or archived. */
export function isSubTaskDone(task: ISubTaskLike): boolean {
    return !!task.completed_at || !!task.archived_at;
}

/**
 * A parent's subtasks, kept in their order: the open ones first, then the
 * done ones (completed or archived), folded under "3 done".
 */
export function splitSubTasks<T extends ISubTaskLike>(
    subTasks: readonly T[],
): { done: T[]; open: T[] } {
    const open: T[] = [];
    const done: T[] = [];
    for (const t of subTasks) {
        (isSubTaskDone(t) ? done : open).push(t);
    }
    return { done, open };
}

/**
 * The progress of a parent, from its subtasks: archived ones are left out,
 * as the server counts them.
 */
export function subTaskProgress(subTasks: readonly ISubTaskLike[]): {
    done: number;
    total: number;
} {
    let done = 0;
    let total = 0;
    for (const t of subTasks) {
        if (t.archived_at) continue;
        total++;
        if (t.completed_at) done++;
    }
    return { done, total };
}

/** What {@link closedLastSubTask} reads of a task answered by the server. */
export interface ISubTaskAnswer {
    completed_at?: null | string;
    /** The parent of a subtask, its counts read after the change. */
    parent?: null | {
        sub_tasks_count: number;
        sub_tasks_done_count: number;
    };
}

/**
 * The answer to completing a subtask says it was its parent's last open
 * one: every subtask of the parent is now done. The parent may itself be
 * done already; the caller knows.
 */
export function closedLastSubTask(task: ISubTaskAnswer): boolean {
    const parent = task.parent;
    return (
        !!task.completed_at &&
        !!parent &&
        parent.sub_tasks_count > 0 &&
        parent.sub_tasks_done_count >= parent.sub_tasks_count
    );
}

/** A task's subtask counts, as the server sends them (left out when 0). */
export function subTaskCounts(task: {
    sub_tasks_count?: number;
    sub_tasks_done_count?: number;
}): { done: number; total: number } {
    return {
        done: task.sub_tasks_done_count ?? 0,
        total: task.sub_tasks_count ?? 0,
    };
}

/** How many of a task's subtasks are still open, from its counts. */
export function openSubTaskCount(task: {
    sub_tasks_count?: number;
    sub_tasks_done_count?: number;
}): number {
    const { done, total } = subTaskCounts(task);
    return Math.max(0, total - done);
}

/** What {@link canMoveUnder} reads of a task. */
export interface IMoveLike {
    archived_at?: null | string;
    id: string;
    parent_task?: null | string;
    sub_tasks_count?: number;
}

/**
 * `task` can go under `parent`, as the server allows: one level only (the
 * parent is a top-level task, the task has no subtasks), never under
 * itself, an archived task or the parent it already has. Archived
 * subtasks aren't counted: the server may still refuse such a task.
 */
export function canMoveUnder(task: IMoveLike, parent: IMoveLike): boolean {
    return (
        task.id !== parent.id &&
        task.parent_task !== parent.id &&
        !parent.parent_task &&
        !parent.archived_at &&
        (task.sub_tasks_count ?? 0) === 0
    );
}
