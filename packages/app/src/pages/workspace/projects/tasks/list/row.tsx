import * as React from 'react';
import { Link } from 'react-router';

import { useCurrentProject } from '@busypeople/app/pages/workspace/projects/project-context';
import { taskPath } from '@busypeople/app/pages/workspace/projects/project-tab';
import { CommentCount } from '@busypeople/app/pages/workspace/projects/tasks/comment-count';
import type {
    ColumnKey,
    ColumnVisibility,
    RowDrop,
    RowZone,
    Status,
    SubTaskState,
    Task,
} from '@busypeople/app/pages/workspace/projects/tasks/list/shared';
import {
    SUB_TASKS_MAX,
    formatDate,
} from '@busypeople/app/pages/workspace/projects/tasks/list/shared';
import type { IItemLabel } from '@busypeople/lib/labels/types';
import {
    isSubTaskDone,
    subTaskCounts,
    subTaskProgress,
} from '@busypeople/lib/projects/sub-tasks';
import { isPastDue, overdueFrom } from '@busypeople/lib/time/due';
import { formatNanoseconds } from '@busypeople/lib/time/duration';
import { DateTime } from '@busypeople/lib/time/types';
import type { WorkspacesApi } from '@busypeople/server/client/api';
import { Checkbox } from '@busypeople/ui/components/checkbox';
import { LabelChips } from '@busypeople/ui/components/label-chip';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import {
    SubTaskFoldButton,
    SubTaskGroup,
    SubTaskProgress,
    SubTaskRail,
} from '@busypeople/ui/components/sub-tasks';
import { User } from '@busypeople/ui/components/user';
import { ViaAppBadges } from '@busypeople/ui/components/via-app-badge';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import type { Workspace } from '@busypeople/ui/hooks/workspace/context';
import { cn } from '@busypeople/ui/lib/utils';

import { UserX } from 'lucide-react';

/**
 * Where the thread line runs in the first cell: under the chevron (the
 * cell's padding, the selection box and the gap, then half the chevron).
 */
const RAIL_LEFT = 'left-[45px]';

/**
 * Dragging a row onto another: under a top-level task, after a subtask,
 * or a subtask out of its parent (a top-level row's edge).
 */
export interface IRowDrag {
    /** What a drop on this row, there, would do; null: not here. */
    drop: (task: Task, zone: RowZone) => RowDrop | null;
    end: () => void;
    /** The row dropped on. */
    onDrop: (task: Task, zone: RowZone) => void;
    start: (task: Task) => void;
}

/** The top and bottom quarters of a row are its edges. */
const zoneOf = (e: React.DragEvent<HTMLElement>): RowZone => {
    const rect = e.currentTarget.getBoundingClientRect();
    const y = (e.clientY - rect.top) / rect.height;
    return y < 0.25 || y > 0.75 ? 'edge' : 'middle';
};

/** What every row of the list takes. */
interface IRowCommonProps {
    columnCount: number;
    columnOrder: ColumnKey[];
    /** Rows can be dragged (the user edits the project's tasks). */
    drag?: IRowDrag;
    luxonLocale: string | null | undefined;
    /** A label chip clicked: the list filtered on it. */
    onLabelClick?: (label: IItemLabel) => void;
    /** An arrow key on the row (fold keys); the parent of a subtask. */
    onRowKeyDown: (
        e: React.KeyboardEvent<HTMLTableRowElement>,
        task: Task,
        parent: Task | null,
    ) => void;
    selectedIds: Set<string>;
    statusById: Map<string, Status>;
    toggleTaskSelection: (task: Task, checked: boolean) => void;
    visibility: ColumnVisibility;
    workspace: Workspace | undefined;
    workspacesApi: WorkspacesApi;
}

interface IProjectTasksListRowProps extends IRowCommonProps {
    /** The done subtasks are shown, not folded into "3 done". */
    doneShown: boolean;
    /** Adds a subtask under it; none: no "Add a subtask". */
    onAddSubTask?: (parent: Task, name: string) => Promise<void>;
    onDoneShownChange: (parent: Task, shown: boolean) => void;
    /** Shows all its subtasks, not only those matching the filter. */
    onShowAllSubTasks: (parent: Task) => void;
    /** Ticks or unticks one of its subtasks; none: their boxes are off. */
    onTickSubTask?: (parent: Task, sub: Task, done: boolean) => Promise<void>;
    /** Its subtasks are unfolded. */
    open: boolean;
    /** Its subtasks, once asked for. */
    subState: SubTaskState | undefined;
    task: Task;
    toggleFold: (task: Task) => void;
}

/**
 * A top-level task, and when unfolded, its subtasks under it on a thread
 * line: the open ones, then "3 done", then "+ Add a subtask".
 */
const ProjectTasksListRow = ({
    doneShown,
    onAddSubTask,
    onDoneShownChange,
    onShowAllSubTasks,
    onTickSubTask,
    open,
    subState,
    task,
    toggleFold,
    ...common
}: IProjectTasksListRowProps) => {
    const { __ } = useI18N();
    const loaded = subState?.kind === 'loaded' ? subState.tasks : null;
    // Only those matching the filter: the others counted, to show.
    const partial = subState?.kind === 'loaded' && !!subState.partial;
    // All loaded, its own subtasks tell (ticked here, heard live); else
    // the server's counts.
    const progress =
        loaded && !partial ? subTaskProgress(loaded) : subTaskCounts(task);
    const hiddenCount = partial
        ? Math.max(
              0,
              (task.sub_tasks_count ?? 0) -
                  (loaded ?? []).filter((t) => !t.archived_at).length,
          )
        : 0;
    const hasSubs = (task.sub_tasks_count ?? 0) > 0 || !!loaded?.length;
    const { columnCount, visibility } = common;

    return (
        <>
            <TaskRow
                {...common}
                context={task.matches === false}
                fold={
                    hasSubs ? (
                        <SubTaskFoldButton
                            number={task.number}
                            open={open}
                            onToggle={() => toggleFold(task)}
                        />
                    ) : null
                }
                hasSubs={hasSubs}
                open={open}
                parent={null}
                progress={
                    hasSubs && progress.total > 0 ? (
                        <SubTaskProgress
                            className={cn('text-muted-foreground')}
                            done={progress.done}
                            total={progress.total}
                        />
                    ) : null
                }
                task={task}
            />

            {open &&
                hasSubs &&
                subState?.kind === 'loading' &&
                Array.from({
                    length: Math.max(
                        1,
                        Math.min(task.sub_tasks_count ?? 1, SUB_TASKS_MAX),
                    ),
                }).map((_, i) => (
                    <SkeletonRow
                        key={`${task.id}-skel-${i}`}
                        sub
                        visibility={visibility}
                    />
                ))}

            {open && hasSubs && subState?.kind === 'error' && (
                <tr className={cn('bg-muted/20', 'border-b', 'h-10')}>
                    <td className={cn('relative')}>
                        <SubTaskRail className={cn(RAIL_LEFT)} end />
                    </td>
                    <td
                        className={cn(
                            'px-3',
                            'py-2',
                            'text-destructive/80',
                            'text-xs',
                        )}
                        colSpan={columnCount - 1}
                    >
                        {__('Failed to load sub-tasks.')}
                    </td>
                </tr>
            )}

            {open && loaded && (
                <SubTaskGroup
                    columnCount={columnCount}
                    doneShown={doneShown}
                    hidden={
                        partial
                            ? {
                                  count: hiddenCount,
                                  onShow: () => onShowAllSubTasks(task),
                              }
                            : undefined
                    }
                    railClassName={cn(RAIL_LEFT)}
                    renderRow={(sub, last) => (
                        <TaskRow
                            {...common}
                            hasSubs={false}
                            open={false}
                            parent={task}
                            railEnd={last}
                            task={sub}
                            onTick={
                                onTickSubTask &&
                                ((done) => onTickSubTask(task, sub, done))
                            }
                        />
                    )}
                    subTasks={loaded}
                    onAdd={onAddSubTask && ((name) => onAddSubTask(task, name))}
                    onDoneShownChange={(shown) =>
                        onDoneShownChange(task, shown)
                    }
                />
            )}
        </>
    );
};

interface ITaskRowProps extends IRowCommonProps {
    /**
     * Listed only for its subtasks that match the filter: dimmed, "Doesn't
     * match".
     */
    context?: boolean;
    /** A parent's chevron. */
    fold?: React.ReactNode;
    hasSubs: boolean;
    /** Ticks or unticks a subtask. */
    onTick?: (done: boolean) => Promise<void>;
    open: boolean;
    /** A subtask's parent; null for a top-level task. */
    parent: Task | null;
    /** A parent's progress ring. */
    progress?: React.ReactNode;
    /** A subtask, last of its group: the rail ends on it. */
    railEnd?: boolean;
    task: Task;
}

/** One row: a top-level task, or a subtask on its parent's thread line. */
const TaskRow = ({
    columnOrder,
    context,
    drag,
    fold,
    hasSubs,
    luxonLocale,
    onLabelClick,
    onRowKeyDown,
    onTick,
    open,
    parent,
    progress,
    railEnd,
    selectedIds,
    statusById,
    task,
    toggleTaskSelection,
    visibility,
    workspace,
    workspacesApi,
}: ITaskRowProps) => {
    const { __, __p } = useI18N();
    const { slug: projectSlug } = useCurrentProject();
    // The box waits while its tick is saved.
    const [ticking, setTicking] = React.useState(false);
    const status = task.status ? statusById.get(task.status) : null;
    const doneAt = task.archived_at ?? task.completed_at;
    const isSubTask = !!parent;
    const done = isSubTaskDone(task);
    // Where a row dragged over this one would land, shown on it.
    const [dropHint, setDropHint] = React.useState<RowDrop | null>(null);
    const nests =
        !!dropHint?.parentTask && !('after' in dropHint && dropHint.after);

    const tick = async (next: boolean) => {
        if (!onTick) return;
        setTicking(true);
        try {
            await onTick(next);
        } finally {
            setTicking(false);
        }
    };

    return (
        <tr
            aria-expanded={hasSubs ? open : undefined}
            className={cn(
                'border-b',
                'hover:bg-muted/40',

                isSubTask ? ['bg-muted/20', 'h-10'] : 'h-12',
                // Dropped here: under it (outlined), or after it / out of
                // its parent (a line).
                nests && [
                    'bg-primary/10',
                    'outline-2',
                    'outline-primary',
                    '-outline-offset-2',
                ],
                dropHint &&
                    !nests &&
                    'shadow-[inset_0_-2px_0_0_var(--primary)]',
            )}
            data-sub-task={isSubTask || undefined}
            draggable={!!drag}
            onDragEnd={() => drag?.end()}
            onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                    setDropHint(null);
                }
            }}
            onDragOver={(e) => {
                const hint = drag?.drop(task, zoneOf(e)) ?? null;
                setDropHint(hint);
                if (!hint) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
            }}
            onDragStart={(e) => {
                if (!drag) return;
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', `#${task.number}`);
                drag.start(task);
            }}
            onDrop={(e) => {
                setDropHint(null);
                if (!drag) return;
                e.preventDefault();
                drag.onDrop(task, zoneOf(e));
            }}
            onKeyDown={(e) => onRowKeyDown(e, task, parent)}
        >
            <td
                className={cn(
                    'pl-3',
                    'pr-1',
                    'py-1.5',
                    'w-20',

                    isSubTask && 'relative',
                )}
            >
                <div className={cn('flex', 'gap-2', 'items-center')}>
                    <Checkbox
                        aria-label={__('Select task')}
                        checked={selectedIds.has(task.id)}
                        onCheckedChange={(c) =>
                            toggleTaskSelection(task, c === true)
                        }
                    />
                    {fold ?? (
                        <span
                            aria-hidden
                            className={cn('inline-block', 'size-5')}
                        />
                    )}
                </div>
                {isSubTask && (
                    <SubTaskRail className={cn(RAIL_LEFT)} end={railEnd} />
                )}
            </td>
            <td className={cn('px-3', 'py-1.5')}>
                {/* A subtask's box in its own column: the name and the
                    labels under it line up. */}
                <div
                    className={cn(
                        'gap-x-2',
                        'gap-y-1',
                        'grid',
                        'items-center',

                        isSubTask ? 'grid-cols-[auto_1fr]' : 'grid-cols-1',
                    )}
                >
                    {isSubTask && (
                        <Checkbox
                            aria-label={
                                done
                                    ? __('Reopen #%d', task.number)
                                    : __('Complete #%d', task.number)
                            }
                            checked={done}
                            className={cn('rounded-full')}
                            disabled={!onTick || ticking || !!task.archived_at}
                            onCheckedChange={(c) => void tick(c === true)}
                        />
                    )}
                    <div
                        className={cn(
                            'flex',
                            'gap-2',
                            'items-center',
                            'min-w-0',
                        )}
                    >
                        <Link
                            className={cn(
                                'hover:underline',

                                context && 'text-muted-foreground',
                                isSubTask &&
                                    done && [
                                        'line-through',
                                        'text-muted-foreground',
                                    ],
                            )}
                            data-task-link={task.id}
                            to={taskPath(projectSlug, task.number)}
                        >
                            <span className={cn('opacity-60', 'tabular-nums')}>
                                {__('#%d', task.number)}
                            </span>{' '}
                            {task.name}
                        </Link>
                        <span
                            className={cn('text-muted-foreground', 'text-xs')}
                        >
                            <CommentCount count={task.comments_count} />
                        </span>
                        <ViaAppBadges
                            created={task.created_via_app}
                            updated={task.updated_via_app}
                        />
                        {task.closed && (
                            // Done without being completed.
                            <span
                                className={cn(
                                    'border',
                                    'px-1.5',
                                    'py-0.5',
                                    'rounded-sm',
                                    'shrink-0',
                                    'text-muted-foreground',
                                    'text-xs',
                                )}
                            >
                                {__p('task-state', 'Closed')}
                            </span>
                        )}
                        {context && (
                            <span
                                className={cn(
                                    'bg-muted',
                                    'px-1.5',
                                    'py-0.5',
                                    'rounded-sm',
                                    'shrink-0',
                                    'text-muted-foreground',
                                    'text-xs',
                                )}
                            >
                                {__('Doesn’t match')}
                            </span>
                        )}
                    </div>
                    {!!task.labels?.length && (
                        <LabelChips
                            className={cn(isSubTask && 'col-start-2')}
                            compact
                            labels={task.labels}
                            max={3}
                            onLabelClick={onLabelClick}
                        />
                    )}
                </div>
            </td>
            {columnOrder.map((key) => {
                if (!visibility[key]) {
                    return null;
                }
                switch (key) {
                    case 'subtasks':
                        return (
                            <td className={cn('px-3', 'py-1.5')} key={key}>
                                {progress}
                            </td>
                        );
                    case 'assignee':
                        return (
                            <td
                                className={cn(
                                    'px-3',
                                    'py-1.5',
                                    'text-muted-foreground',
                                )}
                                key={key}
                            >
                                {task.assignee && workspace ? (
                                    <User
                                        api={workspacesApi}
                                        id={task.assignee}
                                        workspaceId={workspace.id}
                                    />
                                ) : (
                                    <span
                                        className={cn(
                                            'gap-1.5',
                                            'inline-flex',
                                            'italic',
                                            'items-center',
                                            'opacity-60',
                                        )}
                                    >
                                        <UserX className={cn('size-3.5')} />
                                        {__('Unassigned')}
                                    </span>
                                )}
                            </td>
                        );
                    case 'status':
                        return (
                            <td className={cn('px-3', 'py-1.5')} key={key}>
                                {status ? (
                                    <span
                                        className={cn(
                                            'inline-flex',
                                            'gap-1.5',
                                            'items-center',
                                        )}
                                    >
                                        {status.color && (
                                            <span
                                                className={cn(
                                                    'inline-block',
                                                    'rounded-full',
                                                    'size-2',
                                                )}
                                                style={{
                                                    backgroundColor:
                                                        status.color,
                                                }}
                                            />
                                        )}
                                        {status.name}
                                    </span>
                                ) : (
                                    // No status: Todo, as on its page
                                    // and the board (done ones: —).
                                    <span
                                        className={cn('text-muted-foreground')}
                                    >
                                        {doneAt ? '—' : __('Todo')}
                                    </span>
                                )}
                            </td>
                        );
                    case 'created':
                        return (
                            <td
                                className={cn(
                                    'px-3',
                                    'py-1.5',
                                    'text-muted-foreground',
                                    'whitespace-nowrap',
                                )}
                                key={key}
                            >
                                {formatDate(luxonLocale, task.created_at)}
                            </td>
                        );
                    case 'due':
                        return (
                            <td
                                className={cn(
                                    'px-3',
                                    'py-1.5',
                                    'whitespace-nowrap',
                                )}
                                key={key}
                            >
                                <DueCell
                                    closed={
                                        !!task.completed_at ||
                                        !!task.archived_at
                                    }
                                    createdAt={task.created_at}
                                    dueDate={task.due_date}
                                    luxonLocale={luxonLocale}
                                />
                            </td>
                        );
                    case 'done':
                        return (
                            <td
                                className={cn(
                                    'px-3',
                                    'py-1.5',
                                    'text-muted-foreground',
                                    'whitespace-nowrap',
                                )}
                                key={key}
                            >
                                {formatDate(luxonLocale, doneAt) || '—'}
                            </td>
                        );
                }
            })}
        </tr>
    );
};

interface IDueCellProps {
    /**
     * The task is completed or archived: its due date no longer matters, so
     * it is shown muted, never overdue.
     */
    closed: boolean;
    createdAt: string;
    dueDate: string | null | undefined;
    luxonLocale: string | null | undefined;
}

const DueCell = ({
    closed,
    createdAt,
    dueDate,
    luxonLocale,
}: IDueCellProps) => {
    const { __, locale } = useI18N();
    if (!dueDate) {
        return <span className={cn('text-muted-foreground')}>—</span>;
    }
    const due = DateTime.fromISO(dueDate);
    const created = DateTime.fromISO(createdAt);
    const now = DateTime.now();
    // A due date is a day: late once that day is over, counted from then.
    const lateFrom = overdueFrom(dueDate);
    const overdue = !closed && isPastDue(dueDate, now);
    const inRange = !closed && now >= created && now <= due && due > created;
    const progressPct = inRange
        ? Math.max(
              0,
              Math.min(
                  100,
                  ((now.toMillis() - created.toMillis()) /
                      (due.toMillis() - created.toMillis())) *
                      100,
              ),
          )
        : 0;
    const overdueText = overdue
        ? formatNanoseconds(
              String(
                  Math.round(
                      (now.toMillis() - lateFrom.toMillis()) * 1_000_000,
                  ),
              ),
              locale ?? undefined,
              'short',
              'days',
              2,
          )
        : '';
    return (
        <div className={cn('flex', 'flex-col', 'gap-1')}>
            <span
                className={cn(
                    'text-xs',
                    closed
                        ? 'text-muted-foreground'
                        : overdue
                          ? 'text-destructive'
                          : 'text-green-600',
                )}
            >
                {formatDate(luxonLocale, dueDate)}
            </span>
            {overdue && (
                <span className={cn('text-[10px]', 'text-destructive')}>
                    {__('Overdue by %s', overdueText)}
                </span>
            )}
            {inRange && (
                <div className={cn('flex', 'gap-1.5', 'items-center')}>
                    <div
                        className={cn(
                            'bg-linear-to-r',
                            'flex-1',
                            'from-green-500',
                            'h-1',
                            'overflow-hidden',
                            'relative',
                            'rounded',
                            'to-red-500',
                        )}
                    >
                        <div
                            className={cn(
                                'absolute',
                                'bg-muted',
                                'h-full',
                                'right-0',
                                'top-0',
                            )}
                            style={{ width: `${100 - progressPct}%` }}
                        />
                    </div>
                    <span
                        className={cn(
                            'tabular-nums',
                            'text-[10px]',
                            'text-muted-foreground',
                        )}
                    >
                        {Math.round(progressPct)}%
                    </span>
                </div>
            )}
        </div>
    );
};

interface ISkeletonRowProps {
    /** A subtask being loaded, on its parent's thread line. */
    sub?: boolean;
    visibility: ColumnVisibility;
}

const SkeletonRow = ({ sub, visibility }: ISkeletonRowProps) => (
    <tr className={cn('border-b', sub ? ['bg-muted/20', 'h-10'] : 'h-12')}>
        <td className={cn('pl-3', 'pr-1', 'py-1.5', 'relative', 'w-20')}>
            {sub && <SubTaskRail className={cn(RAIL_LEFT)} />}
        </td>
        <td className={cn('px-3', 'py-1.5')}>
            <Skeleton className={cn('h-4', 'w-40')} />
        </td>
        {visibility.subtasks && <td />}
        {visibility.assignee && (
            <td className={cn('px-3', 'py-1.5')}>
                <Skeleton className={cn('h-4', 'w-24')} />
            </td>
        )}
        {visibility.status && (
            <td className={cn('px-3', 'py-1.5')}>
                <Skeleton className={cn('h-4', 'w-20')} />
            </td>
        )}
        {visibility.created && (
            <td className={cn('px-3', 'py-1.5')}>
                <Skeleton className={cn('h-4', 'w-16')} />
            </td>
        )}
        {visibility.due && (
            <td className={cn('px-3', 'py-1.5')}>
                <Skeleton className={cn('h-4', 'w-16')} />
            </td>
        )}
        {visibility.done && (
            <td className={cn('px-3', 'py-1.5')}>
                <Skeleton className={cn('h-4', 'w-16')} />
            </td>
        )}
    </tr>
);

export default ProjectTasksListRow;
