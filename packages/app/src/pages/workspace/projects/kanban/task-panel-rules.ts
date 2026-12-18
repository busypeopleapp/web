import {
    canMove,
    CLOSED_COLUMN,
    COMPLETED_COLUMN,
    type Status,
    statusColumnOf,
    statusOfColumn,
    type Task,
    TODO_COLUMN,
} from '@busypeople/app/pages/workspace/projects/kanban/rules';

/**
 * The column of a task: Closed (never on a board), Completed, its status,
 * or Todo.
 */
export function boardColumnOf(
    task: Pick<Task, 'closed' | 'completed_at' | 'status'>,
): string {
    if (task.closed) return CLOSED_COLUMN;
    return task.completed_at ? COMPLETED_COLUMN : statusColumnOf(task as Task);
}

/**
 * The columns a task may be moved to from the task panel, the current one
 * included, in board order: Todo, the statuses (in the given order),
 * Completed, then Closed. Uses the same rules as drag and drop (see
 * `canMove`); closing is always offered.
 *
 * @param statuses - Every status of the project, in workflow order.
 */
export function statusChoices(
    task: Pick<Task, 'closed' | 'completed_at' | 'status'>,
    statuses: Status[],
): string[] {
    const current = boardColumnOf(task);
    const statusById = new Map(statuses.map((s) => [s.id, s]));
    return [
        TODO_COLUMN,
        ...statuses.map((s) => s.id),
        COMPLETED_COLUMN,
        CLOSED_COLUMN,
    ].filter(
        (c) =>
            c === current ||
            canMove(current, c, statusById, statusColumnOf(task as Task)),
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
 * - out of Completed or Closed: reopen it, then change its status when `to`
 *   is not its own status column;
 * - otherwise: change its status.
 */
export function statusChange(
    task: Pick<Task, 'closed' | 'completed_at' | 'status'>,
    to: string,
): IStatusChange {
    const from = boardColumnOf(task);
    if (to === from) {
        return {};
    }
    if (to === COMPLETED_COLUMN) {
        return { completed: true };
    }
    if (to === CLOSED_COLUMN) {
        return { closed: true };
    }
    const change: IStatusChange =
        from === COMPLETED_COLUMN
            ? { completed: false }
            : from === CLOSED_COLUMN
              ? { closed: false }
              : {};
    if (to !== statusColumnOf(task as Task)) {
        change.status = statusOfColumn(to);
    }
    return change;
}
