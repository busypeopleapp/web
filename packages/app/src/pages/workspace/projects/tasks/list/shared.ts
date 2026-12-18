import { canMoveUnder } from '@busypeople/lib/projects/sub-tasks';
import { DateTime } from '@busypeople/lib/time/types';
import { parseUrlFlag } from '@busypeople/lib/url/params';
import type {
    ProjectsListedTaskOutput,
    StatusesrestTaskStatusOutput,
} from '@busypeople/server/client/api';
import { ProjectsIdTasksGetOrderEnum } from '@busypeople/server/client/api';
import type { PickedMember } from '@busypeople/ui/components/workspace-user-picker';

export type SortKey = ProjectsIdTasksGetOrderEnum;
export type Status = StatusesrestTaskStatusOutput;
/** A member filtered on: picked, or read from the link (maybe removed). */
export type Member = PickedMember & { removed?: boolean };
export type Task = ProjectsListedTaskOutput;

/**
 * A parent's subtasks: all of them once loaded, or with a filter on, only
 * those that match (`partial`), as the filtered list gave them.
 */
export type SubTaskState =
    | { kind: 'error' }
    | { kind: 'loaded'; partial?: boolean; tasks: Task[] }
    | { kind: 'loading' };

/** Whether a parent's subtasks are unfolded. */
export type IsOpen = (taskId: string) => boolean;

/** The ids of a parent's subtasks on screen: unfolded and loaded. */
export function collectVisibleDescendants(
    taskId: string,
    isOpen: IsOpen,
    subStates: Map<string, SubTaskState>,
): string[] {
    if (!isOpen(taskId)) return [];
    const state = subStates.get(taskId);
    if (state?.kind !== 'loaded') return [];
    return state.tasks.map((t) => t.id);
}

/** All visible task ids in display order (top-level + unfolded subtasks). */
export function collectAllVisibleIds(
    tasks: readonly Task[],
    isOpen: IsOpen,
    subStates: Map<string, SubTaskState>,
): string[] {
    const out: string[] = [];
    for (const t of tasks) {
        out.push(t.id);
        out.push(...collectVisibleDescendants(t.id, isOpen, subStates));
    }
    return out;
}

/** What an arrow key does on a row of the list. */
export type FoldKeyAction = 'fold' | 'to-parent' | 'unfold' | 'unfold-all';

/**
 * The fold keys on a row: → unfolds a parent, Shift+→ unfolds them all, ←
 * folds a parent, or from a subtask goes to its parent. Keys typed in a
 * field, or with Alt, Ctrl or Meta, are not theirs.
 */
export function foldKeyAction(
    key: {
        altKey: boolean;
        ctrlKey: boolean;
        key: string;
        metaKey: boolean;
        shiftKey: boolean;
    },
    row: {
        /** The key comes from a text field of the row. */
        fromField: boolean;
        hasSubTasks: boolean;
        isSubTask: boolean;
        open: boolean;
    },
): FoldKeyAction | null {
    if (row.fromField || key.altKey || key.ctrlKey || key.metaKey) {
        return null;
    }
    if (key.key === 'ArrowRight') {
        if (key.shiftKey) return 'unfold-all';
        return row.hasSubTasks && !row.open ? 'unfold' : null;
    }
    if (key.key === 'ArrowLeft' && !key.shiftKey) {
        if (row.isSubTask) return 'to-parent';
        return row.hasSubTasks && row.open ? 'fold' : null;
    }
    return null;
}

/** Optional table columns the user can toggle via the cog menu. The chevron
 *  and the name columns are always visible and are not part of this set. */
/**
 * Where a dragged row lands: under a parent (after one of its subtasks,
 * else first), or out of its parent, a task of its own.
 */
export type RowDrop =
    { after?: string; parentTask: string } | { parentTask: null };

/** Where on a row the pointer is: its middle, or its top or bottom edge. */
export type RowZone = 'edge' | 'middle';

/**
 * What dropping `dragged` on the row of `target` does, or null when it
 * can't go there:
 * - on the middle of a top-level task: under it, first;
 * - on a subtask of another task: in its group, after it;
 * - a subtask on the edge of a top-level task: a task of its own.
 * `draggedHasSubs`: it has subtasks (loaded or counted), so it stays
 * top-level.
 */
export function rowDrop(
    dragged: Task,
    draggedHasSubs: boolean,
    target: Task,
    zone: RowZone,
): RowDrop | null {
    if (dragged.id === target.id) return null;
    const movable = {
        ...dragged,
        sub_tasks_count: draggedHasSubs ? 1 : 0,
    };
    if (target.parent_task) {
        const parent = target.parent_task;
        // Its own group: it's already under that task.
        if (
            draggedHasSubs ||
            dragged.id === parent ||
            dragged.parent_task === parent
        ) {
            return null;
        }
        return { after: target.id, parentTask: parent };
    }
    if (zone === 'edge') {
        return dragged.parent_task ? { parentTask: null } : null;
    }
    return canMoveUnder(movable, target) ? { parentTask: target.id } : null;
}

export type ColumnKey =
    'assignee' | 'created' | 'done' | 'due' | 'status' | 'subtasks';

export type ColumnVisibility = Record<ColumnKey, boolean>;

export const DEFAULT_COLUMN_VISIBILITY: ColumnVisibility = {
    assignee: true,
    created: false,
    done: true,
    due: true,
    status: true,
    subtasks: true,
};

/** Initial left-to-right order of the toggleable columns. */
export const DEFAULT_COLUMN_ORDER: ColumnKey[] = [
    'subtasks',
    'assignee',
    'status',
    'created',
    'due',
    'done',
];

export const PAGE_SIZE = 50;
export const SUB_TASKS_MAX = 50;

export function formatDate(
    luxonLocale: string | null | undefined,
    iso?: string | null,
): string {
    if (!iso) {
        return '';
    }
    return (
        DateTime.fromISO(iso)
            .setLocale(luxonLocale ?? 'en-US')
            .toLocaleString(DateTime.DATE_SHORT) ?? ''
    );
}

// ---------------------------------------------------------------------------
// Due-date filter
// ---------------------------------------------------------------------------

/**
 * Mutually-exclusive presets for filtering the task list by due date. `before`
 * carries an ISO date (`yyyy-MM-dd`); every other preset is parameter-free.
 */
export type DueFilter =
    | { kind: 'none' }
    | { kind: 'with' }
    | { kind: 'without' }
    | { kind: 'week' }
    | { kind: 'month' }
    | { kind: 'before'; date: string };

/** The `projectsIdTasksGet` query params derived from a {@link DueFilter}. */
export interface IDueQuery {
    dueAfter?: string;
    dueBefore?: string;
    withDue?: boolean;
}

/**
 * Translates a {@link DueFilter} into the `withDue` / `due_after` / `due_before`
 * query params. The `week` / `month` windows are resolved against the current
 * time; `before` bounds the due date through the end of the chosen day.
 */
export function dueFilterToQuery(filter: DueFilter): IDueQuery {
    switch (filter.kind) {
        case 'none':
            return {};
        case 'with':
            return { withDue: true };
        case 'without':
            return { withDue: false };
        case 'week': {
            const now = DateTime.now();
            return {
                dueAfter: now.startOf('week').toISO() ?? undefined,
                dueBefore: now.endOf('week').toISO() ?? undefined,
            };
        }
        case 'month': {
            const now = DateTime.now();
            return {
                dueAfter: now.startOf('month').toISO() ?? undefined,
                dueBefore: now.endOf('month').toISO() ?? undefined,
            };
        }
        case 'before': {
            const dt = DateTime.fromISO(filter.date);
            if (!dt.isValid) {
                return {};
            }
            return { dueBefore: dt.endOf('day').toISO() ?? undefined };
        }
    }
}

const DUE_BEFORE_PREFIX = 'before:';

/** Serializes a {@link DueFilter} to a compact URL token, or `undefined` when
 *  the filter is inactive. */
export function serializeDueFilter(filter: DueFilter): string | undefined {
    switch (filter.kind) {
        case 'none':
            return undefined;
        case 'before':
            return filter.date
                ? `${DUE_BEFORE_PREFIX}${filter.date}`
                : undefined;
        default:
            return filter.kind;
    }
}

/** Parses the token produced by {@link serializeDueFilter}. Unknown or
 *  malformed values fall back to `{ kind: 'none' }`. */
export function parseDueFilter(value: string | null): DueFilter {
    switch (value) {
        case 'with':
            return { kind: 'with' };
        case 'without':
            return { kind: 'without' };
        case 'week':
            return { kind: 'week' };
        case 'month':
            return { kind: 'month' };
    }
    if (value?.startsWith(DUE_BEFORE_PREFIX)) {
        const date = value.slice(DUE_BEFORE_PREFIX.length);
        if (DateTime.fromISO(date).isValid) {
            return { date, kind: 'before' };
        }
    }
    return { kind: 'none' };
}

/**
 * How the list treats completed (closed included) or archived tasks:
 * hidden (the default), shown with the others, or shown alone.
 */
export type DoneMode = 'hide' | 'only' | 'show';

/**
 * Parses `?completed=` or `?archived=`: `only`, or a flag (`1`) for shown,
 * as the earlier checkboxes saved it. Anything else hides them.
 */
export function parseDoneMode(value: string | null): DoneMode {
    if (value === 'only') return 'only';
    return parseUrlFlag(value) ? 'show' : 'hide';
}

/** The URL value of a {@link DoneMode}; none for the default. */
export function serializeDoneMode(mode: DoneMode): string | undefined {
    switch (mode) {
        case 'only':
            return 'only';
        case 'show':
            return '1';
        default:
            return undefined;
    }
}
