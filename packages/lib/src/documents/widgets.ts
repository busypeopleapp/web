/**
 * Widgets: blocks of a page showing a project's or a task's data, read with
 * the reader's own rights. Their settings (`config`) are checked by the
 * server against their kind: unknown keys are refused.
 */
import {
    type ILabelTerm,
    printLabelFilter,
} from '@busypeople/lib/labels/filter';
import type { ILabelNames } from '@busypeople/lib/labels/items';
import type { ITaskListQuery } from '@busypeople/lib/projects/list-tasks';

/** The kinds of widget: what they show, and of what. */
export const WIDGET_KINDS = [
    'project.card',
    'project.progress',
    'project.taskCounts',
    'project.taskList',
    'task.card',
    'task.progress',
    'task.taskList',
] as const;
export type WidgetKind = (typeof WIDGET_KINDS)[number];

/** Whether a widget shows a project (else a task). */
export const isProjectWidget = (kind: WidgetKind) =>
    kind.startsWith('project.');

/** How tasks are ordered in a list. */
export const TASK_ORDERS = [
    'position',
    'created',
    'name',
    'assignee',
    'due_date',
    'done_at',
] as const;
export type TaskOrder = (typeof TASK_ORDERS)[number];

/** The columns a task list may show. */
export const TASK_COLUMNS = [
    'status',
    'assignee',
    'due',
    'labels',
    'milestone',
] as const;
export type TaskColumn = (typeof TASK_COLUMNS)[number];

/** What a task count is grouped by. */
export const TASK_GROUPS = ['status', 'assignee', 'milestone'] as const;
export type TaskGroup = (typeof TASK_GROUPS)[number];

/** Which tasks a widget counts or lists; every field optional. */
export interface IWidgetFilter {
    assigned?: boolean | null;
    assignee?: null | string[];
    completed?: 'hide' | 'only' | 'show' | null;
    due?: 'none' | null | { after?: null | string; before?: null | string };
    /** A label filter expression. */
    labels?: null | string;
    milestone?: null | string[];
    /** Sprint numbers, or `current`. */
    sprint?: (number | 'current')[] | null;
    status?: null | string[];
    /**
     * Before labels: tag ids, now values of the `tag` category. Read as
     * "any of them" (see `widgetTaskQuery`); `labels` wins when both are set.
     */
    tag?: null | string[];
}

/** A task list's settings. */
export interface ITaskListConfig {
    columns?: TaskColumn[];
    filter?: IWidgetFilter;
    /** 1 to 50. */
    limit?: number;
    order?: TaskOrder;
    orderDesc?: boolean;
}

/** The most tasks a list shows. */
export const MAX_TASK_LIST_LIMIT = 50;

/** A widget's settings when inserted, as its kind allows. */
export function defaultWidgetConfig(kind: WidgetKind): Record<string, unknown> {
    switch (kind) {
        case 'project.progress':
            return { by: 'tasks' };
        case 'project.taskCounts':
            return { groupBy: 'status' };
        case 'project.taskList':
        case 'task.taskList':
            return {
                columns: ['status', 'assignee', 'due'],
                limit: 10,
                order: 'position',
            };
        default:
            return {};
    }
}

const ids = (list: null | string[] | undefined) =>
    list?.length ? list : undefined;

/**
 * An old filter's tag ids as a label expression: any of their values, by
 * category (`tag::[a, b]`). Ids no longer there are left out; none left:
 * undefined.
 */
function legacyTagExpression(
    ids: string[],
    names: Map<string, ILabelNames>,
): string | undefined {
    const byCategory = new Map<string, string[]>();
    for (const id of ids) {
        const found = names.get(id);
        if (!found) continue;
        byCategory.set(found.category, [
            ...(byCategory.get(found.category) ?? []),
            found.value,
        ]);
    }
    const terms: ILabelTerm[] = [...byCategory].map(([category, values]) => ({
        category,
        kind: 'term',
        op: 'any',
        values,
    }));
    if (terms.length === 0) return undefined;
    return printLabelFilter(
        terms.length === 1 ? terms[0]! : { items: terms, kind: 'or' },
    );
}

/**
 * A widget's filter as the tasks route's query: lists as repeated
 * parameters, due dates at the start or end of the day, completed tasks
 * hidden unless asked for. An old filter's tag ids need the project's
 * value names (`tagNames`, see `labelNamesById`) to become labels.
 */
export function widgetTaskQuery(
    filter: IWidgetFilter = {},
    tagNames?: Map<string, ILabelNames>,
): ITaskListQuery {
    const query: ITaskListQuery = {
        assignee: ids(filter.assignee),
        labels:
            filter.labels ||
            (filter.tag?.length && tagNames
                ? legacyTagExpression(filter.tag, tagNames)
                : undefined),
        milestone: ids(filter.milestone),
        sprint: filter.sprint?.length
            ? filter.sprint.map((s) => String(s))
            : undefined,
        status: ids(filter.status),
    };
    if (typeof filter.assigned === 'boolean') query.assigned = filter.assigned;
    if (filter.due === 'none') query.withDue = false;
    else if (filter.due) {
        if (filter.due.after) query.dueAfter = `${filter.due.after}T00:00:00Z`;
        if (filter.due.before) {
            query.dueBefore = `${filter.due.before}T23:59:59Z`;
        }
    }
    if (filter.completed === 'show') query.completed = true;
    if (filter.completed === 'only') query.completedOnly = true;
    // Left out: undefined fields aren't sent.
    return Object.fromEntries(
        Object.entries(query).filter(([, v]) => v !== undefined),
    ) as ITaskListQuery;
}

/** A task list's `Range`: its first `limit` tasks (10 by default). */
export function widgetRange(limit: number | undefined): string {
    const n = Math.min(MAX_TASK_LIST_LIMIT, Math.max(1, limit ?? 10));
    return `items=0-${n - 1}`;
}

/** The total of a paginated answer (`Content-Range: items 0-9/42`). */
export function rangeTotal(headers: unknown, fallback: number): number {
    const range = String(
        (headers as Record<string, unknown> | undefined)?.['content-range'] ??
            '',
    );
    const total = /\/(\d+)\s*$/.exec(range);
    return total ? Number(total[1]) : fallback;
}

/** What the widget dialog edits, whatever the kind. */
export interface IWidgetSettings {
    by: 'milestones' | 'tasks';
    columns: TaskColumn[];
    completed: 'hide' | 'only' | 'show';
    groupBy: TaskGroup;
    limit: number;
    order: TaskOrder;
    orderDesc: boolean;
}

/** The dialog's values from a widget's settings (defaults filled in). */
export function widgetSettings(
    config: Record<string, unknown> = {},
): IWidgetSettings {
    const filter = (config.filter ?? {}) as IWidgetFilter;
    return {
        by: config.by === 'milestones' ? 'milestones' : 'tasks',
        // A widget saved before labels lists `tags`: read as `labels`.
        columns: Array.isArray(config.columns)
            ? (config.columns as string[]).map(
                  (c) => (c === 'tags' ? 'labels' : c) as TaskColumn,
              )
            : ['status', 'assignee', 'due', 'milestone'],
        completed: filter.completed ?? 'hide',
        groupBy: TASK_GROUPS.includes(config.groupBy as TaskGroup)
            ? (config.groupBy as TaskGroup)
            : 'status',
        limit: typeof config.limit === 'number' ? config.limit : 10,
        order: TASK_ORDERS.includes(config.order as TaskOrder)
            ? (config.order as TaskOrder)
            : 'position',
        orderDesc: config.orderDesc === true,
    };
}

/**
 * A widget's settings from the dialog's values: only the keys its kind
 * takes (the server refuses any other); the filter fields the dialog
 * doesn't edit kept from before. An old `tag` filter becomes `labels`
 * when the project's value names are given (`tagNames`), then goes.
 */
export function widgetConfig(
    kind: WidgetKind,
    settings: IWidgetSettings,
    previous: Record<string, unknown> = {},
    tagNames?: Map<string, ILabelNames>,
): Record<string, unknown> {
    const { tag, ...kept } = (previous.filter ?? {}) as IWidgetFilter;
    const filter: IWidgetFilter = { ...kept, completed: settings.completed };
    if (tag?.length && !filter.labels) {
        const labels = tagNames ? legacyTagExpression(tag, tagNames) : null;
        // Converted, or kept until the names are known.
        if (labels) filter.labels = labels;
        else if (!tagNames) filter.tag = tag;
    }
    switch (kind) {
        case 'project.progress':
            return { by: settings.by };
        case 'project.taskCounts':
            return { filter, groupBy: settings.groupBy };
        case 'project.taskList':
        case 'task.taskList':
            return {
                columns: TASK_COLUMNS.filter((c) =>
                    settings.columns.includes(c),
                ),
                filter,
                limit: Math.min(
                    MAX_TASK_LIST_LIMIT,
                    Math.max(1, Math.round(settings.limit)),
                ),
                order: settings.order,
                orderDesc: settings.orderDesc,
            };
        default:
            return {};
    }
}
