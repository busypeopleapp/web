import type {
    ProjectsApi,
    ProjectsIdTasksGetOrderEnum,
    ProjectsIdTasksGetSubTasksEnum,
} from '@busypeople/server/client/api';

import type { RawAxiosRequestConfig } from 'axios';

/** Request options of the generated client (abort signal…). */
// Named, not taken by position: a new filter shifts every position.
type RequestOptions = RawAxiosRequestConfig;

/**
 * Filters of `GET /projects/{id}/tasks`, by name. Omitted filters are not
 * sent.
 */
export interface ITaskListQuery {
    /** Also include archived tasks. */
    archived?: boolean;
    /**
     * Only archived tasks (overrides `archived`); completed ones stay
     * hidden unless `completed`.
     */
    archivedOnly?: boolean;
    /** Tri-state: only assigned (true) or unassigned (false) tasks. */
    assigned?: boolean | null;
    /** Tasks assigned to one of these users. */
    assignee?: string[];
    /** Also include completed tasks. */
    completed?: boolean;
    /** Only completed tasks. */
    completedOnly?: boolean;
    dueAfter?: string | null;
    dueBefore?: string | null;
    /**
     * Hide closed tasks, whatever `completed` and `completedOnly` say (they
     * include closed tasks otherwise). Boards never show closed tasks.
     */
    excludeClosed?: boolean;
    /** Tasks having each of these categories set (repeatable, ANDed). */
    hasLabel?: string[];
    /** Tasks having each of these `category::value` labels (ANDed). */
    hasLabelValue?: string[];
    /** A label filter expression (the full language). */
    labels?: string;
    /** Tasks of one of these milestones. */
    milestone?: string[];
    /** Partial, case-insensitive match on the name. */
    name?: string;
    order?: ProjectsIdTasksGetOrderEnum;
    orderDesc?: boolean;
    /** Sub-tasks of this task. */
    parentTask?: string | null;
    /** `Range` header, like `items=0-19`. */
    range?: string;
    /**
     * Tasks of one of these sprints: numbers, or `current` for the current
     * sprint.
     */
    sprint?: string[];
    /** Tasks with one of these statuses. */
    status?: string[];
    /**
     * `nested`: top-level rows only, each with its subtasks that match
     * (`sub_tasks`), a parent listed for them alone with `matches: false`.
     * Not with `parentTask`.
     */
    subTasks?: ProjectsIdTasksGetSubTasksEnum;
    /**
     * With `subTasks: nested`: each parent's completed subtasks too,
     * whatever `completed` says (which then filters top-level tasks only).
     */
    subTasksCompleted?: boolean;
    /** Only top-level tasks (when `parentTask` is unset). */
    topLevelOnly?: boolean;
    /** Tri-state: only tasks with (true) or without (false) a due date. */
    withDue?: boolean | null;
    /** Tri-state: only tasks with (true) or without (false) a milestone. */
    withMilestone?: boolean | null;
    /** Tri-state: only tasks with (true) or without (false) a sprint. */
    withSprint?: boolean | null;
    /** Tri-state: only tasks with (true) or without (false) a status. */
    withStatus?: boolean | null;
    /**
     * Tri-state: only tasks with (true) or without (false) sub-tasks (not
     * archived ones). With nested sub-tasks, filters the top-level rows.
     */
    withSubTasks?: boolean | null;
}

/**
 * Lists the tasks of a project with named filters.
 *
 * The generated client takes the filters as positional arguments, and the
 * server adding one shifts every argument after it. Calling through this
 * function keeps each call site naming what it uses.
 */
export function listProjectTasks(
    api: ProjectsApi,
    workspaceId: string,
    projectId: string,
    query: ITaskListQuery = {},
    options?: RequestOptions,
) {
    return api.projectsIdTasksGet(
        workspaceId,
        projectId,
        query.range,
        query.parentTask,
        query.topLevelOnly,
        query.name,
        query.assignee,
        query.assigned,
        query.status,
        query.withStatus,
        query.milestone,
        query.withMilestone,
        query.sprint,
        query.withSprint,
        query.labels || undefined,
        query.hasLabel,
        query.hasLabelValue,
        query.withDue,
        query.dueAfter,
        query.dueBefore,
        query.archived,
        query.archivedOnly,
        query.withSubTasks,
        query.completed,
        query.completedOnly,
        query.excludeClosed,
        query.order,
        query.orderDesc,
        // Nested subtasks and `parent_task` together are refused (422):
        // listing one parent's subtasks wins.
        query.parentTask ? undefined : query.subTasks,
        query.parentTask ? undefined : query.subTasksCompleted,
        options,
    );
}
