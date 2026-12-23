import * as React from 'react';
import { Link } from 'react-router';

import { useProjectMilestones } from '@busypeople/app/pages/workspace/projects/milestones/context';
import { useCurrentProject } from '@busypeople/app/pages/workspace/projects/project-context';
import { taskPath } from '@busypeople/app/pages/workspace/projects/project-tab';
import { useSprintLabels } from '@busypeople/app/pages/workspace/projects/sprints/labels';
import { CompletingStatusIcon } from '@busypeople/app/pages/workspace/projects/status-completes';
import { CommentCount } from '@busypeople/app/pages/workspace/projects/tasks/comment-count';
import type {
    ColumnVisibility,
    Status,
    SubTaskState,
    Task,
} from '@busypeople/app/pages/workspace/projects/tasks/list/shared';
import { formatDate } from '@busypeople/app/pages/workspace/projects/tasks/list/shared';
import type { IItemLabel } from '@busypeople/lib/labels/types';
import {
    subTaskCounts,
    subTaskProgress,
} from '@busypeople/lib/projects/sub-tasks';
import { isPastDue } from '@busypeople/lib/time/due';
import type { WorkspacesApi } from '@busypeople/server/client/api';
import { Checkbox } from '@busypeople/ui/components/checkbox';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@busypeople/ui/components/dropdown-menu';
import { LabelChips } from '@busypeople/ui/components/label-chip';
import { SubTaskChecklist } from '@busypeople/ui/components/sub-task-checklist';
import { SubTaskProgress } from '@busypeople/ui/components/sub-tasks';
import { UserAvatar } from '@busypeople/ui/components/user';
import { ViaAppBadges } from '@busypeople/ui/components/via-app-badge';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import type { Workspace } from '@busypeople/ui/hooks/workspace/context';
import { cn } from '@busypeople/ui/lib/utils';

import { ChevronDown, Clock, Flag, Repeat } from 'lucide-react';

/** Labels shown on a card before "+n". */
const CARD_LABELS_MAX = 2;

interface IProjectTasksListCardProps {
    luxonLocale: string | null | undefined;
    /** Adds a subtask; none: no "Add a subtask". */
    onAddSubTask?: (parent: Task, name: string) => Promise<void>;
    /** A label chip clicked: the list filtered on it. */
    onLabelClick?: (label: IItemLabel) => void;
    /** Changes its status (null: Todo); none: the status can't be changed. */
    onSetStatus?: (task: Task, status: null | string) => Promise<void>;
    /** Shows all its subtasks, not only those matching the filter. */
    onShowAllSubTasks: (parent: Task) => void;
    /** Ticks or unticks one of its subtasks; none: their boxes are off. */
    onTickSubTask?: (parent: Task, sub: Task, done: boolean) => Promise<void>;
    /** Its subtasks are unfolded. */
    open: boolean;
    selectedIds: Set<string>;
    statusById: Map<string, Status>;
    statuses: Status[];
    /** Its subtasks, once asked for. */
    subState: SubTaskState | undefined;
    task: Task;
    toggleFold: (task: Task) => void;
    toggleTaskSelection: (task: Task, checked: boolean) => void;
    /** The table's columns: what the card shows besides the name. */
    visibility: ColumnVisibility;
    workspace: Workspace | undefined;
    workspacesApi: WorkspacesApi;
}

/**
 * A top-level task as a card, for phones: its box, number and status on
 * top, its whole name (three lines at most), then its labels, subtasks,
 * comments and assignee, then its dates, milestone and sprint when set.
 * Its subtasks unfold inside it as a checklist.
 */
const ProjectTasksListCard = ({
    luxonLocale,
    onAddSubTask,
    onLabelClick,
    onSetStatus,
    onShowAllSubTasks,
    onTickSubTask,
    open,
    selectedIds,
    statusById,
    statuses,
    subState,
    task,
    toggleFold,
    toggleTaskSelection,
    visibility,
    workspace,
    workspacesApi,
}: IProjectTasksListCardProps) => {
    const { __, __n, __p } = useI18N();
    const { slug: projectSlug } = useCurrentProject();
    const { byId: milestoneById, enabled: milestonesEnabled } =
        useProjectMilestones();
    const sprintLabels = useSprintLabels();

    const selected = selectedIds.has(task.id);
    const doneAt = task.archived_at ?? task.completed_at;
    const over = !!doneAt || !!task.closed;
    const status = task.status ? statusById.get(task.status) : null;

    const loaded = subState?.kind === 'loaded' ? subState.tasks : null;
    const partial = subState?.kind === 'loaded' && !!subState.partial;
    const progress =
        loaded && !partial ? subTaskProgress(loaded) : subTaskCounts(task);
    const hasSubs = (task.sub_tasks_count ?? 0) > 0 || !!loaded?.length;
    const hiddenCount = partial
        ? Math.max(
              0,
              (task.sub_tasks_count ?? 0) -
                  (loaded ?? []).filter((t) => !t.archived_at).length,
          )
        : 0;

    const overdue = !over && isPastDue(task.due_date);
    const milestone =
        milestonesEnabled && task.milestone
            ? milestoneById.get(task.milestone)
            : undefined;
    const showDue = visibility.due && !!task.due_date;
    const showCreated = visibility.created;
    const showDone = visibility.done && !!doneAt;
    const hasDates =
        showDue || showCreated || showDone || !!milestone || !!task.sprint;

    return (
        <li
            className={cn(
                'border',
                'flex',
                'flex-col',
                'gap-1.5',
                'p-3',
                'rounded-lg',
                'transition-colors',

                selected ? ['bg-primary/5', 'border-primary'] : 'bg-card',
                task.matches === false && 'opacity-70',
            )}
            data-task-card={task.id}
        >
            <div className={cn('flex', 'gap-2.5', 'items-center')}>
                <Checkbox
                    aria-label={__('Select task')}
                    checked={selected}
                    className={cn('size-5')}
                    onCheckedChange={(c) =>
                        toggleTaskSelection(task, c === true)
                    }
                />
                <span
                    className={cn(
                        'tabular-nums',
                        'text-muted-foreground',
                        'text-xs',
                    )}
                >
                    {__('#%d', task.number)}
                </span>
                <ViaAppBadges
                    created={task.created_via_app}
                    updated={task.updated_via_app}
                />
                {task.closed && (
                    <span
                        className={cn(
                            'border',
                            'px-1.5',
                            'rounded-sm',
                            'text-muted-foreground',
                            'text-xs',
                        )}
                    >
                        {__p('task-state', 'Closed')}
                    </span>
                )}
                {task.matches === false && (
                    <span
                        className={cn(
                            'bg-muted',
                            'px-1.5',
                            'rounded-sm',
                            'text-muted-foreground',
                            'text-xs',
                        )}
                    >
                        {__('Doesn’t match')}
                    </span>
                )}
                {visibility.status && (
                    <div className={cn('ml-auto')}>
                        <StatusPill
                            done={!!doneAt}
                            status={status}
                            statuses={statuses}
                            onPick={
                                onSetStatus &&
                                ((next) => onSetStatus(task, next))
                            }
                        />
                    </div>
                )}
            </div>

            <Link
                className={cn(
                    'font-medium',
                    'hover:underline',
                    'leading-snug',
                    'line-clamp-3',
                    'pl-7.5',
                    'text-[0.9375rem]',

                    over && ['line-through', 'text-muted-foreground'],
                )}
                data-task-link={task.id}
                to={taskPath(projectSlug, task.number)}
            >
                {task.name}
            </Link>

            <div
                className={cn(
                    'flex',
                    'flex-wrap',
                    'gap-2',
                    'items-center',
                    'pl-7.5',
                    'text-muted-foreground',
                    'text-xs',
                )}
            >
                {!!task.labels?.length && (
                    <LabelChips
                        labels={task.labels}
                        max={CARD_LABELS_MAX}
                        onLabelClick={onLabelClick}
                    />
                )}
                <span className={cn('flex-1')} />
                {visibility.subtasks && hasSubs && progress.total > 0 && (
                    <button
                        aria-expanded={open}
                        aria-label={
                            open
                                ? __('Fold the subtasks of #%d', task.number)
                                : __('Unfold the subtasks of #%d', task.number)
                        }
                        className={cn(
                            'border',
                            'flex',
                            'gap-1',
                            'hover:bg-muted',
                            'items-center',
                            'min-h-8',
                            'px-2',
                            'rounded-md',
                        )}
                        type="button"
                        onClick={() => toggleFold(task)}
                    >
                        <SubTaskProgress
                            done={progress.done}
                            total={progress.total}
                        />
                        <ChevronDown
                            aria-hidden
                            className={cn(
                                'size-3.5',
                                'transition-transform',

                                open && 'rotate-180',
                            )}
                        />
                    </button>
                )}
                <CommentCount count={task.comments_count} />
                {visibility.assignee && task.assignee && workspace && (
                    <UserAvatar
                        api={workspacesApi}
                        id={task.assignee}
                        size="sm"
                        workspaceId={workspace.id}
                    />
                )}
            </div>

            {hasDates && (
                <div
                    className={cn(
                        'flex',
                        'flex-wrap',
                        'gap-x-3',
                        'gap-y-1',
                        'items-center',
                        'pl-7.5',
                        'text-muted-foreground',
                        'text-xs',
                    )}
                >
                    {showDue && (
                        <span
                            className={cn(
                                'flex',
                                'gap-1',
                                'items-center',

                                overdue && 'text-destructive',
                            )}
                        >
                            <Clock aria-hidden className={cn('size-3.5')} />
                            {overdue
                                ? __(
                                      'Overdue since %s',
                                      formatDate(luxonLocale, task.due_date),
                                  )
                                : __p(
                                      'task-due',
                                      'Due %s',
                                      formatDate(luxonLocale, task.due_date),
                                  )}
                        </span>
                    )}
                    {milestone && (
                        <span className={cn('flex', 'gap-1', 'items-center')}>
                            <Flag aria-hidden className={cn('size-3.5')} />
                            {milestone.name}
                        </span>
                    )}
                    {!!task.sprint && (
                        <span className={cn('flex', 'gap-1', 'items-center')}>
                            <Repeat aria-hidden className={cn('size-3.5')} />
                            {sprintLabels.short(task.sprint)}
                        </span>
                    )}
                    {showCreated && (
                        <span>
                            {__(
                                'Created %s',
                                formatDate(luxonLocale, task.created_at),
                            )}
                        </span>
                    )}
                    {showDone && (
                        <span>
                            {task.archived_at
                                ? __(
                                      'Archived %s',
                                      formatDate(luxonLocale, task.archived_at),
                                  )
                                : __(
                                      'Completed %s',
                                      formatDate(luxonLocale, doneAt),
                                  )}
                        </span>
                    )}
                </div>
            )}

            {open && hasSubs && (
                <div className={cn('border-l-2', 'ml-2.5', 'mt-1', 'pl-4')}>
                    <SubTaskChecklist
                        error={subState?.kind === 'error'}
                        renderName={(sub) => (
                            <Link
                                className={cn('hover:underline')}
                                to={taskPath(projectSlug, sub.number)}
                            >
                                {sub.name}
                            </Link>
                        )}
                        subTasks={loaded ?? undefined}
                        onAdd={
                            onAddSubTask && ((name) => onAddSubTask(task, name))
                        }
                        onToggle={
                            onTickSubTask &&
                            ((sub, done) => onTickSubTask(task, sub, done))
                        }
                    />
                    {hiddenCount > 0 && (
                        <button
                            className={cn(
                                'hover:underline',
                                'min-h-8',
                                'text-muted-foreground',
                                'text-xs',
                            )}
                            type="button"
                            onClick={() => onShowAllSubTasks(task)}
                        >
                            {__n(
                                '%d other subtask doesn’t match: show it',
                                '%d other subtasks don’t match: show them',
                                hiddenCount,
                                hiddenCount,
                            )}
                        </button>
                    )}
                </div>
            )}
        </li>
    );
};

interface IStatusPillProps {
    /** Completed or archived: no status reads "—", as in the table. */
    done: boolean;
    /** Picks a status (null: Todo); none: shown, not changed. */
    onPick?: (status: null | string) => Promise<void>;
    status: null | Status | undefined;
    statuses: Status[];
}

/** The task's status as a pill; a menu of the statuses when it can change. */
const StatusPill = ({ done, onPick, status, statuses }: IStatusPillProps) => {
    const { __ } = useI18N();
    const [saving, setSaving] = React.useState(false);
    const name = status?.name ?? (done ? '—' : __('Todo'));
    const content = (
        <>
            <span
                aria-hidden
                className={cn('inline-block', 'rounded-full', 'size-2')}
                style={{
                    backgroundColor: status?.color || 'var(--muted-foreground)',
                }}
            />
            <span className={cn('max-w-36', 'truncate')}>{name}</span>
        </>
    );
    const pillClass = cn(
        'bg-muted',
        'flex',
        'font-medium',
        'gap-1.5',
        'items-center',
        'px-2.5',
        'py-1',
        'rounded-full',
        'text-xs',
    );
    if (!onPick) {
        return <span className={pillClass}>{content}</span>;
    }
    const pick = async (next: null | string) => {
        if (next === (status?.id ?? null)) return;
        setSaving(true);
        try {
            await onPick(next);
        } finally {
            setSaving(false);
        }
    };
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <button
                    aria-label={__('Status: %s', name)}
                    className={cn(pillClass, 'hover:bg-accent', 'min-h-8')}
                    disabled={saving}
                    type="button"
                >
                    {content}
                    <ChevronDown aria-hidden className={cn('size-3')} />
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => void pick(null)}>
                    {__('Todo')}
                </DropdownMenuItem>
                {statuses.map((s) => (
                    <DropdownMenuItem
                        key={s.id}
                        onSelect={() => void pick(s.id)}
                    >
                        <span
                            aria-hidden
                            className={cn(
                                'inline-block',
                                'rounded-full',
                                'size-2',
                            )}
                            style={{
                                backgroundColor:
                                    s.color || 'var(--muted-foreground)',
                            }}
                        />
                        {s.name}
                        {s.completes && <CompletingStatusIcon />}
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
};

export default ProjectTasksListCard;
