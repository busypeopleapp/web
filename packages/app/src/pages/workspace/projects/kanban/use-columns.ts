import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
    COLUMN_PAGE_SIZE,
    type ColumnTasks,
    COMPLETED_COLUMN,
    filtersKey,
    type IBoardFilters,
    statusOfColumn,
} from '@busypeople/app/pages/workspace/projects/kanban/rules';
import { listProjectTasks } from '@busypeople/lib/projects/list-tasks';
import {
    ProjectsIdTasksGetOrderEnum,
    type ProjectsApi,
} from '@busypeople/server/client/api';

/** Loading state of one column. */
export interface IColumnLoad {
    error: boolean;
    /** More tasks exist than the column shows. */
    hasMore: boolean;
    /** Number of tasks the column shows; "Show more" raises it. */
    limit: number;
    loading: boolean;
}

/**
 * Loads the tasks of every board column, in manual order (`position`) or
 * completion order for Completed, and
 * keeps them in one place so a drop can update two columns at once and be
 * rolled back.
 *
 * Each column is loaded on its own, narrowed by the board's filters: open
 * top-level tasks of its status, or without a status for Todo; for
 * Completed, completed top-level tasks of any status, most recently
 * completed first. Fetching one
 * extra task tells whether there are more than the column shows.
 */
export function useColumns(
    projectsApi: ProjectsApi,
    workspaceId: string,
    projectId: string,
    columnIds: string[],
    filters: IBoardFilters,
) {
    // Same filters, same object: columns reload only when filters change.
    const key = filtersKey(filters);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const stableFilters = useMemo(() => filters, [key]);
    const [tasks, setTasks] = useState<ColumnTasks>({});
    const [loads, setLoads] = useState<Record<string, IColumnLoad>>({});
    // Latest request per column, to ignore responses that arrive late.
    const requests = useRef<Record<string, number>>({});

    const load = useCallback(
        (column: string, limit: number) => {
            const request = (requests.current[column] ?? 0) + 1;
            requests.current[column] = request;
            setLoads((l) => ({
                ...l,
                [column]: {
                    error: false,
                    hasMore: false,
                    limit,
                    loading: true,
                },
            }));
            const completed = column === COMPLETED_COLUMN;
            const status = completed ? null : statusOfColumn(column);
            listProjectTasks(projectsApi, workspaceId, projectId, {
                archived: stableFilters.archived,
                assignee: stableFilters.assignees.length
                    ? stableFilters.assignees
                    : undefined,
                completedOnly: completed || undefined,
                // Boards never show closed tasks, the done column included.
                excludeClosed: true,
                labels: stableFilters.labels || undefined,
                milestone: stableFilters.milestones.length
                    ? stableFilters.milestones
                    : undefined,
                order: completed
                    ? ProjectsIdTasksGetOrderEnum.DoneAt
                    : ProjectsIdTasksGetOrderEnum.Position,
                range: `items=0-${limit}`,
                sprint: stableFilters.sprints.length
                    ? stableFilters.sprints
                    : undefined,
                status: status ? [status] : undefined,
                topLevelOnly: true,
                withStatus: status || completed ? undefined : false,
            })
                .then((res) => {
                    if (requests.current[column] !== request) return;
                    setTasks((t) => ({
                        ...t,
                        [column]: res.data.list.slice(0, limit),
                    }));
                    setLoads((l) => ({
                        ...l,
                        [column]: {
                            error: false,
                            hasMore: res.data.list.length > limit,
                            limit,
                            loading: false,
                        },
                    }));
                })
                .catch(() => {
                    if (requests.current[column] !== request) return;
                    setLoads((l) => ({
                        ...l,
                        [column]: {
                            error: true,
                            hasMore: false,
                            limit,
                            loading: false,
                        },
                    }));
                });
        },
        [projectsApi, workspaceId, projectId, stableFilters],
    );

    // (Re)load every column when the board, its columns or filters change.
    const columnsKey = columnIds.join(',');
    useEffect(() => {
        setTasks({});
        for (const column of columnsKey.split(',')) {
            load(column, COLUMN_PAGE_SIZE);
        }
    }, [load, columnsKey]);

    /** Reloads columns with their current limit. */
    const reload = useCallback(
        (columns: string[]) => {
            for (const column of columns) {
                load(column, loads[column]?.limit ?? COLUMN_PAGE_SIZE);
            }
        },
        [load, loads],
    );

    /** Shows one more page of a column. */
    const showMore = useCallback(
        (column: string) => {
            load(
                column,
                (loads[column]?.limit ?? COLUMN_PAGE_SIZE) + COLUMN_PAGE_SIZE,
            );
        },
        [load, loads],
    );

    return { loads, reload, setTasks, showMore, tasks };
}
