import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
    COLUMN_PAGE_SIZE,
    type ColumnTasks,
    COMPLETED_COLUMN,
    filtersKey,
    type IBoardFilters,
    statusOfColumn,
    type Task,
} from '@busypeople/app/pages/workspace/projects/kanban/rules';
import { readPages } from '@busypeople/lib/http/read-pages';
import {
    type ITaskListQuery,
    listProjectTasks,
} from '@busypeople/lib/projects/list-tasks';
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

/** The most recently completed first. */
const byCompletion = (a: Task, b: Task) =>
    Date.parse(b.completed_at ?? '') - Date.parse(a.completed_at ?? '');

/**
 * Loads the tasks of every board column, in manual order (`position`) or
 * completion order for Completed, and
 * keeps them in one place so a drop can update two columns at once and be
 * rolled back.
 *
 * Each column is loaded on its own, narrowed by the board's filters: open
 * top-level tasks of its status, or without a status for Todo; for
 * Completed, completed top-level tasks of any status, most recently
 * completed first. The column of a status that completes (`completing`)
 * has its completed tasks too, which Completed then leaves out. Fetching one
 * extra task tells whether there are more than the column shows.
 *
 * @param completing - The statuses among the columns that complete their
 *   tasks.
 * @param statusIds - Every status of the project.
 */
export function useColumns(
    projectsApi: ProjectsApi,
    workspaceId: string,
    projectId: string,
    columnIds: string[],
    filters: IBoardFilters,
    completing: ReadonlySet<string>,
    statusIds: string[],
) {
    // Same filters, same object: columns reload only when filters change.
    const key = filtersKey(filters);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const stableFilters = useMemo(() => filters, [key]);
    const completingKey = [...completing].join(',');
    const statusesKey = statusIds.join(',');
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
            const kept = completingKey ? completingKey.split(',') : [];
            const query: ITaskListQuery = {
                archived: stableFilters.archived,
                assignee: stableFilters.assignees.length
                    ? stableFilters.assignees
                    : undefined,
                completed: (!!status && kept.includes(status)) || undefined,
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
                sprint: stableFilters.sprints.length
                    ? stableFilters.sprints
                    : undefined,
                status: status ? [status] : undefined,
                topLevelOnly: true,
                withStatus: status || completed ? undefined : false,
            };
            const list = async (only: ITaskListQuery = {}) =>
                (
                    await readPages(
                        (range) =>
                            listProjectTasks(
                                projectsApi,
                                workspaceId,
                                projectId,
                                { ...query, ...only, range },
                            ),
                        limit + 1,
                        (res) => res.data.list,
                    )
                ).flatMap((res) => res.data.list);
            // Completed, without the tasks the completing columns keep:
            // those of the other statuses, and those without one.
            const others = statusesKey
                .split(',')
                .filter((id) => id && !kept.includes(id));
            const read =
                completed && kept.length
                    ? Promise.all([
                          list({ withStatus: false }),
                          others.length ? list({ status: others }) : [],
                      ]).then((lists) => lists.flat().sort(byCompletion))
                    : list();
            read.then((found) => {
                if (requests.current[column] !== request) return;
                setTasks((t) => ({
                    ...t,
                    [column]: found.slice(0, limit),
                }));
                setLoads((l) => ({
                    ...l,
                    [column]: {
                        error: false,
                        hasMore: found.length > limit,
                        limit,
                        loading: false,
                    },
                }));
            }).catch(() => {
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
        [
            projectsApi,
            workspaceId,
            projectId,
            stableFilters,
            completingKey,
            statusesKey,
        ],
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
