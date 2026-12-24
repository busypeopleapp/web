import { useEffect, useMemo, useRef, useState } from 'react';

import { KanbanCardOverlay } from '@busypeople/app/pages/workspace/projects/kanban/card';
import { KanbanColumn } from '@busypeople/app/pages/workspace/projects/kanban/column';
import {
    CardDragContext,
    useCardDragSupported,
    useTouchNoticeDismissed,
} from '@busypeople/app/pages/workspace/projects/kanban/drag';
import {
    acceptsDrop,
    boardColumnOf,
    buildPositionRequest,
    columnOf,
    COMPLETED_COLUMN,
    completingIds,
    type ColumnTasks,
    dropStateOf,
    type IBoardFilters,
    type IDragData,
    isCompleted,
    moveTask,
    orderStatuses,
    type Status,
    type Task,
} from '@busypeople/app/pages/workspace/projects/kanban/rules';
import { TaskPanel } from '@busypeople/app/pages/workspace/projects/kanban/task-panel';
import { useColumns } from '@busypeople/app/pages/workspace/projects/kanban/use-columns';
import { useFillHeight } from '@busypeople/app/pages/workspace/projects/kanban/use-fill-height';
import { useCurrentProject } from '@busypeople/app/pages/workspace/projects/project-context';
import {
    createBatcher,
    LIVE_BATCH_MS,
    LIVE_READS_MAX,
    useTaskCommentEvents,
    useTaskEvents,
} from '@busypeople/app/pages/workspace/projects/task-events';
import { sameIds } from '@busypeople/app/pages/workspace/projects/tasks/patch';
import { useAskCompleteParent } from '@busypeople/app/pages/workspace/projects/tasks/use-ask-complete-parent';
import { describeError } from '@busypeople/lib/error/describe';
import {
    isInvalidRequestError,
    isNotFoundError,
} from '@busypeople/lib/error/service.error';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useMissedChanges from '@busypeople/ui/hooks/realtime/use-missed-changes';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import {
    closestCorners,
    DndContext,
    type DragEndEvent,
    DragOverlay,
    type DragOverEvent,
    type DragStartEvent,
    PointerSensor,
    type UniqueIdentifier,
    useSensor,
    useSensors,
} from '@dnd-kit/core';
import { X } from 'lucide-react';

/** A board column. */
export interface IBoardColumn {
    color?: string;
    /** Column id: the status id, or TODO_COLUMN. */
    column: string;
    /** The status completes the tasks that reach it. */
    completes?: boolean;
    /** A status of the project's group, which the project uses. */
    fromGroup?: boolean;
    name: string;
}

interface IKanbanBoardProps {
    /** Columns, in display order. */
    columns: IBoardColumn[];
    /** Which tasks the columns show. */
    filters: IBoardFilters;
    luxonLocale: string | undefined;
    projectId: string;
    /** Project statuses, by id, for the move rules. */
    statusById: Map<string, Status>;
    workspaceId: string;
}

/**
 * The board: columns of tasks in manual order, with drag and drop to reorder
 * a column or move a task to another column.
 *
 * - On drag start, the columns are saved, to roll back.
 * - While dragging over an accepting column, the card moves into it to show
 *   where it will land.
 * - On drop, the board keeps the new place and sends
 *   `PUT /projects/{id}/tasks/{task_id}/position` (see `buildPositionRequest`),
 *   which also reopens a task dragged out of Completed, and completes or
 *   reopens it with a status that completes its tasks. A drop in Completed
 *   sends `PUT /projects/{id}/tasks/{task_id}/completed` instead, and puts
 *   the card on top.
 *   A failure rolls back; a 422 (the column changed meanwhile) reloads the
 *   two columns instead.
 */
export const KanbanBoard = ({
    columns,
    filters,
    luxonLocale,
    projectId,
    statusById,
    workspaceId,
}: IKanbanBoardProps) => {
    const { __ } = useI18N();
    const { projects: projectsApi } = useAPI();
    const { getLogger } = useLogger();
    const { ask: askCompleteParent, dialog: completeParentDialog } =
        useAskCompleteParent();

    const columnIds = columns.map((c) => c.column);
    // The columns that keep their completed tasks.
    const completing = completingIds(
        columnIds.flatMap((id) => statusById.get(id) ?? []),
    );
    const { loads, reload, setTasks, showMore, tasks } = useColumns(
        projectsApi,
        workspaceId,
        projectId,
        columnIds,
        filters,
        completing,
        [...statusById.keys()],
    );
    const scrollerRef = useRef<HTMLDivElement>(null);
    const boardHeight = useFillHeight(scrollerRef);
    // Drag handlers read the latest columns, not the ones of their render.
    const tasksRef = useRef(tasks);
    tasksRef.current = tasks;

    const [dragging, setDragging] = useState<IDragData | null>(null);
    // Columns before the drag, to roll back.
    const snapshot = useRef<ColumnTasks | null>(null);
    const [movingTaskId, setMovingTaskId] = useState<string | null>(null);
    const [moveError, setMoveError] = useState(false);
    // Task shown in the side panel, opened by a click on its card.
    const [openTaskId, setOpenTaskId] = useState<string | null>(null);
    const statuses = useMemo(
        () => orderStatuses([...statusById.values()]),
        [statusById],
    );

    // After a change in the task panel: replace the card with the task as
    // the server returns it (not merged: cleared fields, like a removed due
    // date, are omitted from the response), or reload
    // the columns it leaves and enters (it may also no longer match the
    // board's assignee, milestone or label filter).
    const onTaskChanged = (updated: Task) => {
        const current = tasksRef.current;
        const from = columnOf(current, updated.id);
        const to = boardColumnOf(updated, completing);
        const old = from
            ? current[from].find((t) => t.id === updated.id)
            : undefined;
        const filteredOut =
            (filters.assignees.length > 0 &&
                (old?.assignee ?? null) !== (updated.assignee ?? null)) ||
            (filters.milestones.length > 0 &&
                (old?.milestone ?? null) !== (updated.milestone ?? null)) ||
            (!!filters.labels &&
                !sameIds(
                    old?.labels?.map((l) => l.id) ?? [],
                    updated.labels?.map((l) => l.id) ?? [],
                ));
        if (from && from === to && !filteredOut) {
            setTasks((c) => ({
                ...c,
                [to]: (c[to] ?? []).map((t) =>
                    t.id === updated.id ? updated : t,
                ),
            }));
            return;
        }
        reload(
            [...new Set([from, to])].filter(
                (c): c is string => !!c && columnIds.includes(c),
            ),
        );
    };

    // Heard live: a card's task read again (its counts, its state), moved
    // or dropped as needed; a deleted one taken off. A task without a card
    // (created elsewhere, or that may match the filters now) has its column
    // read again. Not while a card is dragged or saved: right after.
    const takeOff = (taskId: string) =>
        setTasks((c) => {
            const column = columnOf(c, taskId);
            if (!column) return c;
            return {
                ...c,
                [column]: c[column].filter((t) => t.id !== taskId),
            };
        });
    const busyRef = useRef(false);
    busyRef.current = !!dragging || !!movingTaskId;
    const onBatch = useRef<(ids: Set<string>) => void>(() => {});
    onBatch.current = (ids) => {
        const later = () => ids.forEach((id) => batcher.add(id));
        if (busyRef.current) {
            later();
            return;
        }
        if (ids.size > LIVE_READS_MAX) {
            reload(columnIds);
            return;
        }
        const read = (taskId: string) =>
            projectsApi
                .projectsIdTasksTaskIdGet(workspaceId, projectId, taskId)
                .then((res) => res.data)
                .catch((err: unknown) => {
                    if (isNotFoundError(err)) takeOff(taskId);
                    getLogger(
                        '@busypeople/app/pages/workspace/projects/kanban/board:live',
                    ).debug('failed to read a changed card again', {
                        error: describeError(err),
                        projectId,
                        taskId,
                    });
                    return null;
                });
        void Promise.all([...ids].map(read)).then((found) => {
            if (busyRef.current) {
                later();
                return;
            }
            const entered = new Set<string>();
            for (const task of found) {
                if (!task || task.parent_task) continue;
                if (columnOf(tasksRef.current, task.id)) onTaskChanged(task);
                else entered.add(boardColumnOf(task, completing));
            }
            // Each column once, however many tasks it got.
            reload(columnIds.filter((c) => entered.has(c)));
        });
    };
    const batcher = useMemo(
        () => createBatcher(LIVE_BATCH_MS, (ids) => onBatch.current(ids)),
        [],
    );
    useEffect(() => () => batcher.cancel(), [batcher]);
    // Changes missed for good: every column again, once no card is dragged
    // or saved.
    const [stale, setStale] = useState(false);
    useMissedChanges(() => setStale(true));
    const busy = !!dragging || !!movingTaskId;
    useEffect(() => {
        if (!stale || busy) return;
        setStale(false);
        reload(columnIds);
    }, [busy, columnIds, reload, stale]);
    useTaskEvents(projectId, (event) => {
        // Subtasks have no card: their parent's own event follows.
        if (event.parentTask) return;
        if (event.type === 'task.deleted') {
            // Dragged or saved meanwhile: found missing right after.
            if (busyRef.current) batcher.add(event.id);
            else takeOff(event.id);
            return;
        }
        batcher.add(event.id);
    });
    // A comment written or deleted: its card's count, as the event gives it
    // (a subtask has no card).
    useTaskCommentEvents(projectId, (event) => {
        const count = event.commentsCount;
        if (event.parentTask || count === null) return;
        const column = columnOf(tasksRef.current, event.task);
        if (!column) return;
        setTasks((c) => ({
            ...c,
            [column]: (c[column] ?? []).map((t) =>
                t.id === event.task ? { ...t, comments_count: count } : t,
            ),
        }));
    });

    // A press only becomes a drag after moving 5px, so a click opens the task.
    // No drag on touch screens: a swipe scrolls the board instead.
    // Nothing moves on an archived project or in a read-only workspace.
    const archived = !!useCurrentProject().project.archived_at;
    const { readOnly } = useWorkspaceState();
    const touchScreen = !useCardDragSupported();
    const dragSupported = !touchScreen && !archived && !readOnly;
    // Tells touch screen users why cards don't move, until dismissed.
    const [touchNoticeDismissed, dismissTouchNotice] =
        useTouchNoticeDismissed();
    const showTouchNotice =
        touchScreen && !archived && !readOnly && !touchNoticeDismissed;
    const pointerSensor = useSensor(PointerSensor, {
        activationConstraint: { distance: 5 },
    });
    const sensors = useSensors(...(dragSupported ? [pointerSensor] : []));

    // The column of a drop target: a column itself, or the column of a card.
    const containerOf = (id: UniqueIdentifier): string | undefined => {
        const key = String(id);
        return columnIds.includes(key) ? key : columnOf(tasksRef.current, key);
    };

    const onDragStart = (event: DragStartEvent) => {
        setMoveError(false);
        snapshot.current = tasksRef.current;
        setDragging((event.active.data.current as IDragData) ?? null);
    };

    // Moves the card into another accepting column while dragging over it.
    const onDragOver = ({ active, over }: DragOverEvent) => {
        if (!over || !dragging) return;
        const taskId = String(active.id);
        const current = tasksRef.current;
        const from = columnOf(current, taskId);
        const to = containerOf(over.id);
        if (!from || !to || from === to) return;
        if (!acceptsDrop(dropStateOf(to, dragging, statusById))) return;
        const overIndex = (current[to] ?? []).findIndex(
            (t) => t.id === String(over.id),
        );
        const index = overIndex >= 0 ? overIndex : (current[to] ?? []).length;
        setTasks(moveTask(current, taskId, from, to, index));
    };

    const onDragCancel = () => {
        if (snapshot.current) setTasks(snapshot.current);
        snapshot.current = null;
        setDragging(null);
    };

    const onDragEnd = async ({ active, over }: DragEndEvent) => {
        const drag = dragging;
        const before = snapshot.current;
        snapshot.current = null;
        setDragging(null);
        if (!drag || !before) return;
        // Dropped outside any accepting column: back to where it was.
        if (!over) {
            setTasks(before);
            return;
        }

        const taskId = String(active.id);
        let after = tasksRef.current;
        const to = columnOf(after, taskId);
        if (!to) {
            setTasks(before);
            return;
        }
        // Final place inside the target column: where the card was dropped.
        if (containerOf(over.id) === to && String(over.id) !== taskId) {
            const overIndex = after[to].findIndex(
                (t) => t.id === String(over.id),
            );
            if (overIndex >= 0) {
                after = moveTask(after, taskId, to, to, overIndex);
            }
        }
        if (
            to !== drag.from &&
            !acceptsDrop(dropStateOf(to, drag, statusById))
        ) {
            setTasks(before);
            return;
        }
        // Completed is sorted by completion date: no manual order inside
        // it, and a newly completed task goes on top.
        if (to === COMPLETED_COLUMN) {
            if (drag.from === COMPLETED_COLUMN) {
                setTasks(before);
                return;
            }
            after = moveTask(after, taskId, to, to, 0);
        }
        // Dropped where it started: nothing to save.
        const indexBefore = before[drag.from].findIndex((t) => t.id === taskId);
        const indexAfter = after[to].findIndex((t) => t.id === taskId);
        if (to === drag.from && indexBefore === indexAfter) {
            setTasks(before);
            return;
        }

        setTasks(after);
        setMovingTaskId(taskId);
        // Completed with its subtasks, before the move itself.
        let completedFirst = false;
        try {
            // Completed by the drop, with open subtasks: "Only #120" or
            // "Complete all 3", asked first. Closed without an answer, the
            // card goes back.
            const completes = completing.has(to);
            const withSubTasks =
                to === COMPLETED_COLUMN ||
                (completes && to !== drag.from && !isCompleted(drag.task))
                    ? await askCompleteParent(drag.task)
                    : false;
            if (withSubTasks === null) {
                setTasks(before);
                return;
            }
            // A status completes the task alone: its subtasks first.
            if (withSubTasks && to !== COMPLETED_COLUMN) {
                await projectsApi.projectsIdTasksTaskIdCompletedPut(
                    workspaceId,
                    projectId,
                    taskId,
                    { completed: true, with_sub_tasks: true },
                );
                completedFirst = true;
            }
            const res =
                to === COMPLETED_COLUMN
                    ? await projectsApi.projectsIdTasksTaskIdCompletedPut(
                          workspaceId,
                          projectId,
                          taskId,
                          withSubTasks
                              ? { completed: true, with_sub_tasks: true }
                              : { completed: true },
                      )
                    : await projectsApi.projectsIdTasksTaskIdPositionPut(
                          workspaceId,
                          projectId,
                          taskId,
                          buildPositionRequest(
                              drag.from,
                              to,
                              after[to],
                              taskId,
                              completes,
                          ),
                      );
            // Keep the task as the server returns it (new status, position,
            // completion). Replaced, not merged: cleared fields are omitted
            // from the response, so a merge would keep their old values.
            setTasks((c) => ({
                ...c,
                [to]: (c[to] ?? []).map((t) =>
                    t.id === taskId ? res.data : t,
                ),
            }));
            // Not where the server says it is (an open task of a status that
            // completes, dropped in Completed, stays in its column).
            const shown = boardColumnOf(res.data, completing);
            if (shown !== to) {
                reload([to, shown].filter((c) => columnIds.includes(c)));
            }
            getLogger(
                '@busypeople/app/pages/workspace/projects/kanban/board:onDragEnd',
            ).debug('task card moved', {
                from: drag.from,
                projectId,
                taskId,
                to,
            });
        } catch (err) {
            setTasks(before);
            if (isInvalidRequestError(err)) {
                // The target column changed meanwhile: show it as it is now.
                getLogger(
                    '@busypeople/app/pages/workspace/projects/kanban/board:onDragEnd',
                ).debug('task move rejected, reloading the two columns', {
                    error: describeError(err),
                    from: drag.from,
                    projectId,
                    taskId,
                    to,
                });
                reload([drag.from, to]);
            } else {
                getLogger(
                    '@busypeople/app/pages/workspace/projects/kanban/board:onDragEnd',
                ).debug('failed to move task, card rolled back', {
                    error: describeError(err),
                    from: drag.from,
                    projectId,
                    taskId,
                    to,
                });
                setMoveError(true);
                if (completedFirst) reload([drag.from, to]);
            }
        } finally {
            setMovingTaskId(null);
        }
    };

    return (
        <div className={cn('flex', 'flex-col', 'gap-4')}>
            {moveError && (
                <Alert variant="destructive">
                    <AlertTitle>{__('Error')}</AlertTitle>
                    <AlertDescription>
                        {__('Failed to move task.')}
                    </AlertDescription>
                </Alert>
            )}
            {showTouchNotice && (
                <div className={cn('relative')}>
                    <Alert className={cn('pr-12')} variant="warning">
                        <AlertTitle>
                            {__('Dragging is off on touch screens')}
                        </AlertTitle>
                        <AlertDescription>
                            {__(
                                'A swipe scrolls the board. To move a task, tap its card and change its status.',
                            )}
                        </AlertDescription>
                    </Alert>
                    <Button
                        aria-label={__('Dismiss')}
                        className={cn('absolute', 'right-2', 'top-2')}
                        size="icon"
                        variant="ghost"
                        onClick={dismissTouchNotice}
                    >
                        <X aria-hidden />
                    </Button>
                </div>
            )}
            <CardDragContext.Provider value={dragSupported}>
                <DndContext
                    collisionDetection={closestCorners}
                    sensors={sensors}
                    onDragCancel={onDragCancel}
                    onDragEnd={onDragEnd}
                    onDragOver={onDragOver}
                    onDragStart={onDragStart}
                >
                    {/* Fills the screen height: columns scroll their cards,
                        and the horizontal scrollbar stays at the bottom of
                        the screen. */}
                    <div
                        className={cn(
                            'flex',
                            'gap-4',
                            'items-start',
                            'overflow-x-auto',
                            'p-1',
                            'pb-2',
                        )}
                        ref={scrollerRef}
                        style={{ height: boardHeight }}
                    >
                        {columns.map((c) => (
                            <KanbanColumn
                                color={c.color}
                                column={c.column}
                                completes={c.completes}
                                dropState={dropStateOf(
                                    c.column,
                                    dragging,
                                    statusById,
                                )}
                                fromGroup={c.fromGroup}
                                key={c.column}
                                load={loads[c.column]}
                                luxonLocale={luxonLocale}
                                movingTaskId={movingTaskId}
                                name={c.name}
                                tasks={tasks[c.column] ?? []}
                                workspaceId={workspaceId}
                                onOpenTask={(t) => {
                                    getLogger(
                                        '@busypeople/app/pages/workspace/projects/kanban/board:onOpenTask',
                                    ).debug('task panel opened', {
                                        taskId: t.id,
                                    });
                                    setOpenTaskId(t.id);
                                }}
                                onShowMore={() => showMore(c.column)}
                                onTaskChanged={onTaskChanged}
                            />
                        ))}
                    </div>
                    {/* The copy that follows the pointer, above every column. */}
                    <DragOverlay dropAnimation={null}>
                        {dragging && (
                            <KanbanCardOverlay
                                luxonLocale={luxonLocale}
                                task={dragging.task}
                                workspaceId={workspaceId}
                            />
                        )}
                    </DragOverlay>
                </DndContext>
            </CardDragContext.Provider>
            {completeParentDialog}
            <TaskPanel
                projectId={projectId}
                statuses={statuses}
                taskId={openTaskId}
                workspaceId={workspaceId}
                onClose={() => {
                    getLogger(
                        '@busypeople/app/pages/workspace/projects/kanban/board:onClose',
                    ).debug('task panel closed', { taskId: openTaskId });
                    setOpenTaskId(null);
                }}
                onTaskChanged={onTaskChanged}
            />
        </div>
    );
};
