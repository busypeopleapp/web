import { Link } from 'react-router';

import { useCardDrag } from '@busypeople/app/pages/workspace/projects/kanban/drag';
import type {
    IDragData,
    Task,
} from '@busypeople/app/pages/workspace/projects/kanban/rules';
import { KanbanSubTasks } from '@busypeople/app/pages/workspace/projects/kanban/sub-tasks-popover';
import { useProjectMilestones } from '@busypeople/app/pages/workspace/projects/milestones/context';
import { useCurrentProject } from '@busypeople/app/pages/workspace/projects/project-context';
import { taskPath } from '@busypeople/app/pages/workspace/projects/project-tab';
import { useProjectSprints } from '@busypeople/app/pages/workspace/projects/sprints/context';
import { CommentCount } from '@busypeople/app/pages/workspace/projects/tasks/comment-count';
import { formatDate } from '@busypeople/app/pages/workspace/projects/tasks/list/shared';
import { isPastDue } from '@busypeople/lib/time/due';
import { Badge } from '@busypeople/ui/components/badge';
import { LabelChips } from '@busypeople/ui/components/label-chip';
import { SubTaskProgress } from '@busypeople/ui/components/sub-tasks';
import { UserAvatar } from '@busypeople/ui/components/user';
import { ViaAppBadges } from '@busypeople/ui/components/via-app-badge';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
    CalendarClock,
    CircleCheck,
    Flag,
    IterationCw,
    SquareCheck,
} from 'lucide-react';

const cardClasses = [
    'bg-card',
    'border',
    'flex',
    'flex-col',
    'gap-2',
    'p-3',
    'rounded-lg',
    'shadow-xs',
    'text-sm',
];

/** The task's number on its card: a click there opens the task page. */
const NUMBER_SLOT = 'kanban-card-number';

interface IKanbanCardBodyProps {
    /**
     * The card on the board, not its copy following the pointer: its
     * progress pill opens the subtasks.
     */
    interactive?: boolean;
    luxonLocale: string | undefined;
    onTaskChanged?: (task: Task) => void;
    task: Task;
    workspaceId: string;
}

// What a card shows, GitLab-style: the name (ticked once completed), its labels (the first three,
// the rest behind "+n"), then the milestone and the sprint badges (when the
// project uses them), then a footer with the task number,
// the due date (red when overdue, unless the task is completed or
// archived), the subtasks' progress (a pill opening them as a checklist)
// and the assignee's avatar.
const KanbanCardBody = ({
    interactive,
    luxonLocale,
    onTaskChanged,
    task,
    workspaceId,
}: IKanbanCardBodyProps) => {
    const { __ } = useI18N();
    const { workspaces: workspacesApi } = useAPI();
    const { byId: milestoneById, enabled: milestonesEnabled } =
        useProjectMilestones();
    const milestone =
        milestonesEnabled && task.milestone
            ? milestoneById.get(task.milestone)
            : undefined;
    // A completed or archived task is never overdue; a due date is a day,
    // late once over.
    const overdue =
        !task.completed_at && !task.archived_at && isPastDue(task.due_date);
    // Ticked: a status that completes shows its completed tasks beside the
    // open ones.
    const completed = !!task.completed_at;
    const subTasks = task.sub_tasks_count ?? 0;
    const { enabled: sprintsEnabled } = useProjectSprints();
    const sprint = sprintsEnabled ? task.sprint : undefined;

    return (
        <>
            <span
                className={cn(
                    'font-medium',
                    'leading-snug',

                    completed && 'text-muted-foreground',
                )}
            >
                {completed && (
                    <CircleCheck
                        aria-label={__('Completed')}
                        className={cn(
                            'align-text-bottom',
                            'inline',
                            'mr-1.5',
                            'size-4',
                        )}
                        data-slot="kanban-card-completed"
                        role="img"
                    />
                )}
                {task.name}
            </span>
            {/* The "more" toggle stops its events, so it neither opens the
                panel nor starts a drag. */}
            {!!task.labels?.length && (
                <LabelChips compact labels={task.labels} max={3} />
            )}
            {(milestone || sprint) && (
                <div className={cn('flex', 'flex-wrap', 'gap-1')}>
                    {milestone && (
                        <Badge
                            className={cn(
                                'max-w-full',

                                // A completed milestone is struck through.
                                !!milestone.completed_at && 'opacity-70',
                            )}
                            title={
                                milestone.completed_at
                                    ? __('%s (completed)', milestone.name)
                                    : milestone.name
                            }
                            variant="secondary"
                        >
                            <Flag />
                            <span
                                className={cn(
                                    'truncate',

                                    !!milestone.completed_at && 'line-through',
                                )}
                            >
                                {milestone.name}
                            </span>
                        </Badge>
                    )}
                    {sprint && (
                        <Badge variant="outline">
                            <IterationCw />
                            {__('Sprint %d', sprint)}
                        </Badge>
                    )}
                </div>
            )}
            {/* Wraps in a narrow column: the number, due date, subtasks
                and comments together don't always fit on one line. */}
            <div
                className={cn(
                    'flex',
                    'flex-wrap',
                    'gap-x-3',
                    'gap-y-1',
                    'items-center',
                    'mt-0.5',
                    'text-muted-foreground',
                    'text-xs',
                )}
            >
                <span
                    className={cn(
                        'flex',
                        'gap-1',
                        'items-center',
                        'shrink-0',
                        'tabular-nums',

                        interactive && [
                            'cursor-pointer',
                            'hover:text-foreground',
                            'hover:underline',
                        ],
                    )}
                    data-slot={NUMBER_SLOT}
                >
                    <SquareCheck className={cn('size-3.5')} />
                    {__('#%d', task.number)}
                </span>
                {task.due_date && (
                    <span
                        className={cn(
                            'flex',
                            'gap-1',
                            'items-center',
                            'shrink-0',

                            overdue && 'text-destructive',
                        )}
                        title={__('Due date')}
                    >
                        <CalendarClock className={cn('size-3.5')} />
                        {formatDate(luxonLocale, task.due_date)}
                    </span>
                )}
                {subTasks > 0 &&
                    (interactive ? (
                        <KanbanSubTasks
                            task={task}
                            onParentChanged={onTaskChanged}
                        />
                    ) : (
                        <SubTaskProgress
                            done={task.sub_tasks_done_count ?? 0}
                            total={subTasks}
                        />
                    ))}
                <CommentCount count={task.comments_count} />
                <ViaAppBadges
                    created={task.created_via_app}
                    updated={task.updated_via_app}
                />
                {task.assignee && (
                    <UserAvatar
                        api={workspacesApi}
                        className={cn('ml-auto')}
                        id={task.assignee}
                        size="sm"
                        workspaceId={workspaceId}
                    />
                )}
            </div>
        </>
    );
};

interface IKanbanCardProps extends IKanbanCardBodyProps {
    /**
     * The card's column accepts the card being dragged. When it does not,
     * the card is not a drop target either.
     */
    accepting: boolean;
    /** Column the card is in: a status id, or TODO_COLUMN. */
    column: string;
    /** The card is being saved to its new place. */
    moving: boolean;
    /** Opens the task panel. */
    onOpen: (task: Task) => void;
    /** Its task changed from the card (completed from its checklist…). */
    onTaskChanged?: (task: Task) => void;
}

/**
 * A task card in a column: a click opens the task panel (on its number, or
 * with Ctrl/Cmd or the middle button, the task page), and the card can be
 * dragged to another place in its column or to another column. While a card is
 * dragged, the other cards move aside to show where it will land.
 */
export const KanbanCard = ({
    accepting,
    column,
    luxonLocale,
    moving,
    onOpen,
    onTaskChanged,
    task,
    workspaceId,
}: IKanbanCardProps) => {
    const dragEnabled = useCardDrag();
    const { isDragging, listeners, setNodeRef, transform, transition } =
        useSortable({
            data: { from: column, task } satisfies IDragData,
            disabled: {
                draggable: moving || !dragEnabled,
                droppable: !accepting,
            },
            id: task.id,
        });
    // The task page: its number, Ctrl/Cmd or middle click.
    const { slug } = useCurrentProject();

    return (
        <li
            ref={setNodeRef}
            style={{
                transform: CSS.Translate.toString(transform),
                transition,
            }}
        >
            {/* A click opens the task panel; moving the pointer a few
                pixels while pressed starts a drag instead, and the click
                ending a drag is cancelled. On touch screens there is no
                drag: a tap opens the panel, a swipe scrolls the board. */}
            <Link
                className={cn(
                    'block',
                    'focus-visible:outline-none',
                    'focus-visible:ring-[3px]',
                    'focus-visible:ring-ring/50',
                    'hover:border-foreground/40',
                    'transition-colors',

                    ...cardClasses,
                    // Only a draggable card captures touches; otherwise a
                    // swipe on it scrolls the board.
                    dragEnabled && ['cursor-grab', 'touch-none'],
                    // The card stays as a faded placeholder at the drop
                    // location while its copy follows the pointer.
                    isDragging && 'opacity-40',
                    moving && ['animate-pulse', 'pointer-events-none'],
                )}
                to={taskPath(slug, task.number)}
                onClick={(e) => {
                    if (
                        e.defaultPrevented ||
                        e.button !== 0 ||
                        e.metaKey ||
                        e.ctrlKey ||
                        e.shiftKey ||
                        e.altKey ||
                        // On the number: the link is followed.
                        (e.target as Element).closest(
                            `[data-slot="${NUMBER_SLOT}"]`,
                        )
                    ) {
                        return;
                    }
                    e.preventDefault();
                    onOpen(task);
                }}
                {...listeners}
            >
                <KanbanCardBody
                    interactive
                    luxonLocale={luxonLocale}
                    task={task}
                    workspaceId={workspaceId}
                    onTaskChanged={onTaskChanged}
                />
            </Link>
        </li>
    );
};

/**
 * The copy of a card that follows the pointer while it is dragged.
 */
export const KanbanCardOverlay = (props: IKanbanCardBodyProps) => (
    <div
        className={cn(
            'cursor-grabbing',
            'rotate-2',
            'shadow-lg',
            'w-68',

            ...cardClasses,
        )}
    >
        <KanbanCardBody {...props} />
    </div>
);
