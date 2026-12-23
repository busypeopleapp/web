import {
    boardColumnOf,
    canMove,
    CLOSED_COLUMN,
    COMPLETED_COLUMN,
    completingIds,
    isCompleted,
    type Status,
    statusColumnOf,
    statusOfColumn,
    type TaskState,
    TODO_COLUMN,
} from '@busypeople/app/pages/workspace/projects/kanban/rules';

/**
 * The state of a task as the pickers show it: Closed, Completed, its status
 * or Todo. A task completed by its status shows that status.
 *
 * @param statuses - Every status of the project.
 */
export function pickedColumnOf(task: TaskState, statuses: Status[]): string {
    return boardColumnOf(task, completingIds(statuses));
}

/**
 * The columns a task may be moved to from the task panel, the current one
 * included, in board order: Todo, the statuses (in the given order),
 * Completed, then Closed. Uses the same rules as drag and drop (see
 * `canMove`); closing is always offered, completing unless its status
 * completed it already.
 *
 * @param statuses - Every status of the project, in workflow order.
 */
export function statusChoices(task: TaskState, statuses: Status[]): string[] {
    const current = pickedColumnOf(task, statuses);
    const statusById = new Map(statuses.map((s) => [s.id, s]));
    return [
        TODO_COLUMN,
        ...statuses.map((s) => s.id),
        COMPLETED_COLUMN,
        CLOSED_COLUMN,
    ].filter(
        (c) =>
            c === current ||
            (!(c === COMPLETED_COLUMN && isCompleted(task)) &&
                canMove(current, c, statusById, statusColumnOf(task))),
    );
}

/** What to send to move a task to another column from the task panel. */
export interface IStatusChange {
    /**
     * `PUT …/closed` first: true to close the task (completed or not), false
     * to reopen a closed one.
     */
    closed?: boolean;
    /**
     * `PUT …/completed` first: true to complete the task, false to reopen
     * it.
     */
    completed?: boolean;
    /** Then `PATCH` the task status: a status id, or null for Todo. */
    status?: string | null;
}

/**
 * The requests moving a task to column `to`, like the task details page:
 *
 * - to Completed: complete the task, which keeps its status (a closed task
 *   becomes completed);
 * - to Closed: close the task, which keeps its status (a completed task
 *   becomes closed);
 * - to a status that completes: change its status, and the server completes
 *   it. A closed task is completed first, as a status change leaves it
 *   closed;
 * - out of Completed or Closed: reopen it, then change its status when `to`
 *   is not its own status column;
 * - otherwise: change its status. Out of a status that completes, the server
 *   reopens it.
 *
 * @param statuses - Every status of the project.
 */
export function statusChange(
    task: TaskState,
    to: string,
    statuses: Status[],
): IStatusChange {
    const from = pickedColumnOf(task, statuses);
    if (to === from) {
        return {};
    }
    if (to === COMPLETED_COLUMN) {
        return { completed: true };
    }
    if (to === CLOSED_COLUMN) {
        return { closed: true };
    }
    const completes = completingIds(statuses).has(to);
    const change: IStatusChange = {};
    if (from === CLOSED_COLUMN) {
        if (completes) change.completed = true;
        else change.closed = false;
    } else if (from === COMPLETED_COLUMN && !completes) {
        change.completed = false;
    }
    if (to !== statusColumnOf(task)) {
        change.status = statusOfColumn(to);
    }
    return change;
}

/**
 * Whether a change completes a task that was not: by the flag, or by a
 * status that completes. Its open subtasks are then asked about.
 */
export function completesTask(
    task: TaskState,
    change: IStatusChange,
    statuses: Status[],
): boolean {
    return (
        !isCompleted(task) &&
        (change.completed === true ||
            (!!change.status && completingIds(statuses).has(change.status)))
    );
}
