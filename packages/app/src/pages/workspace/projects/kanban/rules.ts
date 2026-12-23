import type {
    ProjectsTaskOutput,
    StatusesrestTaskStatusOutput,
} from '@busypeople/server/client/api';

export type Status = StatusesrestTaskStatusOutput;
export type Task = ProjectsTaskOutput;

/** Tasks shown per column at first, and added by each "Show more". */
export const COLUMN_PAGE_SIZE = 20;

/**
 * Column id of the Todo column (tasks without a status). Other columns use
 * their status id.
 */
export const TODO_COLUMN = 'todo';

/**
 * Column id of the Completed column: completed tasks, most recently
 * completed first. Completion is a flag, not a status: a completed task
 * keeps its status, and is hidden from the other columns, except the column
 * of a status that completes its tasks (see `completingIds`), which keeps
 * its own.
 */
export const COMPLETED_COLUMN = 'completed';

/**
 * The closed state, offered beside the statuses (the task panel, the task
 * page, the palette): never a board column, since boards never show closed
 * tasks. A closed task is done without being completed, keeps its status,
 * and may be closed from any status.
 */
export const CLOSED_COLUMN = 'closed';

/**
 * How a column reacts to the card being dragged: `source` is the card's own
 * column, `allowed` a possible new status, `forbidden` one the status graph
 * does not allow.
 */
export type DropState = 'allowed' | 'forbidden' | 'idle' | 'source';

/** What tells the state of a task: its status, completed, closed. */
export type TaskState = Pick<Task, 'closed' | 'completed_at' | 'status'>;

/** Data attached to a draggable card. */
export interface IDragData {
    /** Column the card is dragged from: a status id, or TODO_COLUMN. */
    from: string;
    task: Task;
}

/**
 * Sorts statuses along the workflow: statuses reachable from Todo first,
 * then the ones that follow them, and so on (breadth-first, so loops in the
 * graph are fine). Statuses at the same depth, and unreachable ones at the
 * end, keep the API order.
 */
export function orderStatuses(statuses: Status[]): Status[] {
    const depth = new Map<string, number>();
    const queue = statuses.filter((s) => s.from_todo).map((s) => s.id);
    queue.forEach((id) => depth.set(id, 0));
    for (let i = 0; i < queue.length; i++) {
        const current = queue[i];
        for (const s of statuses) {
            if (!depth.has(s.id) && s.after_statuses.includes(current)) {
                depth.set(s.id, (depth.get(current) ?? 0) + 1);
                queue.push(s.id);
            }
        }
    }
    const unreachable = Number.MAX_SAFE_INTEGER;
    return statuses
        .map((s, index) => ({ index, s }))
        .sort(
            (a, b) =>
                (depth.get(a.s.id) ?? unreachable) -
                    (depth.get(b.s.id) ?? unreachable) || a.index - b.index,
        )
        .map(({ s }) => s);
}

/**
 * Whether a task in column `from` may move to column `to` (a status id,
 * TODO_COLUMN, COMPLETED_COLUMN or CLOSED_COLUMN).
 *
 * - Completed, Closed and Todo always accept a task.
 * - A status column follows the status graph: the target status must allow
 *   tasks from Todo (`from_todo`) or from the task's status
 *   (`after_statuses`).
 * - A completed task keeps its status, so dragged out of Completed it is
 *   checked from that status (`current`), and may go back to its own
 *   status column.
 *
 * @param current - Column of the task's status (its status id, or
 *   TODO_COLUMN). Only needed when `from` is COMPLETED_COLUMN or
 *   CLOSED_COLUMN.
 */
export function canMove(
    from: string,
    to: string,
    statusById: Map<string, Status>,
    current: string = from,
): boolean {
    if (to === from) {
        return false;
    }
    if (to === COMPLETED_COLUMN || to === CLOSED_COLUMN || to === TODO_COLUMN) {
        return true;
    }
    const target = statusById.get(to);
    if (!target) {
        return false;
    }
    const origin =
        from === COMPLETED_COLUMN || from === CLOSED_COLUMN ? current : from;
    if (origin === to) {
        return true;
    }
    return origin === TODO_COLUMN
        ? target.from_todo
        : target.after_statuses.includes(origin);
}

/** Column of a task's status: its status id, or TODO_COLUMN. */
export function statusColumnOf(task: Pick<Task, 'status'>): string {
    return task.status ?? TODO_COLUMN;
}

/** Completed, and not closed. */
export function isCompleted(task: TaskState): boolean {
    return !!task.completed_at && !task.closed;
}

/**
 * The ids of the statuses that complete the tasks reaching them. Their
 * column keeps its completed tasks, which are not in Completed.
 */
export function completingIds(statuses: Status[]): Set<string> {
    return new Set(statuses.filter((s) => s.completes).map((s) => s.id));
}

/**
 * The column of a task: Closed (never on a board), Completed, its status,
 * or Todo.
 *
 * @param completing - The completing statuses that have a column: their
 *   completed tasks are there. On a board, only the ones it shows; the
 *   others leave their tasks in Completed.
 */
export function boardColumnOf(
    task: TaskState,
    completing: ReadonlySet<string>,
): string {
    if (task.closed) return CLOSED_COLUMN;
    const own = statusColumnOf(task);
    return task.completed_at && !completing.has(own) ? COMPLETED_COLUMN : own;
}

/**
 * The task status to save for column `column`: null for Todo.
 */
export function statusOfColumn(column: string): string | null {
    return column === TODO_COLUMN ? null : column;
}

/**
 * How the column `column` reacts while `dragging` is being dragged.
 */
export function dropStateOf(
    column: string,
    dragging: IDragData | null,
    statusById: Map<string, Status>,
): DropState {
    if (!dragging) {
        return 'idle';
    }
    if (column === dragging.from) {
        return 'source';
    }
    // Already completed, in the column of a status that completes.
    if (column === COMPLETED_COLUMN && isCompleted(dragging.task)) {
        return 'forbidden';
    }
    return canMove(
        dragging.from,
        column,
        statusById,
        statusColumnOf(dragging.task),
    )
        ? 'allowed'
        : 'forbidden';
}

/** Whether a column accepts the card being dragged (own column included). */
export function acceptsDrop(state: DropState): boolean {
    return state === 'allowed' || state === 'source';
}

/** The tasks shown in each column, by column id. */
export type ColumnTasks = Record<string, Task[]>;

/** The column showing task `taskId`, if any. */
export function columnOf(
    columns: ColumnTasks,
    taskId: string,
): string | undefined {
    return Object.keys(columns).find((c) =>
        columns[c].some((t) => t.id === taskId),
    );
}

/**
 * Moves task `taskId` from column `from` to position `index` of column `to`
 * (which can be the same column). Returns new lists; the input is not
 * modified. `index` is clamped to the target column.
 */
export function moveTask(
    columns: ColumnTasks,
    taskId: string,
    from: string,
    to: string,
    index: number,
): ColumnTasks {
    const task = columns[from]?.find((t) => t.id === taskId);
    if (!task) {
        return columns;
    }
    const source = columns[from].filter((t) => t.id !== taskId);
    const target = from === to ? source : [...(columns[to] ?? [])];
    const at = Math.max(0, Math.min(index, target.length));
    target.splice(at, 0, task);
    return { ...columns, [from]: source, [to]: target };
}

/** Body of `PUT /projects/{id}/tasks/{task_id}/position`. */
export interface IPositionRequest {
    /** Task the moved task comes right after; null puts it first. */
    after: string | null;
    /** Reopen the task: it is dragged out of the Completed column. */
    reopen?: boolean;
    /**
     * Target column, only when the task changes column: a status id, or null
     * for Todo. Omitted when the task is reordered inside its own column.
     */
    status?: string | null;
}

/**
 * Builds the position request for a drop.
 *
 * The task is anchored on the task shown right above it in the target column
 * (never on an index: completed, archived and not yet loaded tasks are not
 * shown), or null when it was dropped at the top.
 *
 * A task dragged out of Completed is reopened, unless the target status
 * completes its tasks, and always gets the target column's status (it may
 * be its own status).
 *
 * @param from - Column the task was dragged from.
 * @param to - Column the task was dropped in (not COMPLETED_COLUMN, see
 *   `PUT /projects/{id}/tasks/{task_id}/completed` for that).
 * @param target - Tasks of the target column after the drop, including the
 *   moved task at its new place.
 * @param taskId - The moved task.
 * @param completes - The target status completes its tasks.
 */
export function buildPositionRequest(
    from: string,
    to: string,
    target: Task[],
    taskId: string,
    completes = false,
): IPositionRequest {
    const index = target.findIndex((t) => t.id === taskId);
    const after = index > 0 ? target[index - 1].id : null;
    if (from === COMPLETED_COLUMN && !completes) {
        return { after, reopen: true, status: statusOfColumn(to) };
    }
    return from === to ? { after } : { after, status: statusOfColumn(to) };
}

/** Which tasks a board shows, on top of its columns. */
export interface IBoardFilters {
    /** Show archived tasks too. */
    archived: boolean;
    /** Only tasks assigned to one of these users; empty for no filter. */
    assignees: string[];
    /** A label filter expression; '' for no filter. */
    labels: string;
    /** Only tasks of one of these milestones; empty for no filter. */
    milestones: string[];
    /**
     * Only tasks of one of these sprints (numbers, or `current`); empty for
     * no filter.
     */
    sprints: string[];
}

/** Filters of the general board: not archived tasks of anyone. */
export const NO_FILTERS: IBoardFilters = {
    archived: false,
    assignees: [],
    labels: '',
    milestones: [],
    sprints: [],
};

/** A stable key of filters, to reload columns only when they change. */
export function filtersKey(filters: IBoardFilters): string {
    return JSON.stringify([
        filters.assignees,
        filters.archived,
        filters.milestones,
        filters.sprints,
        filters.labels,
    ]);
}

/**
 * The status columns of a board, in display order (Todo excluded, it always
 * comes first).
 *
 * @param statuses - Every status of the project.
 * @param boardStatuses - The board's active statuses, in display order.
 *   Empty, or with no id still in the project, means every status in
 *   workflow order (see `orderStatuses`). Unknown ids are skipped.
 */
export function boardStatuses(
    statuses: Status[],
    boardStatuses: string[],
): Status[] {
    const byId = new Map(statuses.map((s) => [s.id, s]));
    const picked = boardStatuses
        .map((id) => byId.get(id))
        .filter((s): s is Status => s !== undefined);
    return picked.length ? picked : orderStatuses(statuses);
}
