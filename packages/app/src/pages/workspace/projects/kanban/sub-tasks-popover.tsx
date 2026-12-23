import * as React from 'react';
import { Link } from 'react-router';

import type { Task } from '@busypeople/app/pages/workspace/projects/kanban/rules';
import { useSubTasks } from '@busypeople/app/pages/workspace/projects/kanban/use-sub-tasks';
import { useCurrentProject } from '@busypeople/app/pages/workspace/projects/project-context';
import { taskPath } from '@busypeople/app/pages/workspace/projects/project-tab';
import { useTaskEvents } from '@busypeople/app/pages/workspace/projects/task-events';
import {
    subTaskCounts,
    subTaskProgress,
} from '@busypeople/lib/projects/sub-tasks';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@busypeople/ui/components/popover';
import { SubTaskChecklist } from '@busypeople/ui/components/sub-task-checklist';
import { SubTaskProgress } from '@busypeople/ui/components/sub-tasks';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useBurst from '@busypeople/ui/hooks/realtime/use-burst';
import useMissedChanges from '@busypeople/ui/hooks/realtime/use-missed-changes';
import { cn } from '@busypeople/ui/lib/utils';

/** Inside a card: neither opens it, nor drags it, nor moves it by keys. */
const stop = (e: React.SyntheticEvent) => e.stopPropagation();

interface IKanbanSubTasksProps {
    /** The parent completed from the toast, as the server answers it. */
    onParentChanged?: (task: Task) => void;
    /** The parent, on its card. */
    task: Task;
}

/**
 * A parent card's progress pill: it opens its subtasks as a checklist, to
 * tick one, open one or add one without leaving the board.
 */
export const KanbanSubTasks = ({
    onParentChanged,
    task,
}: IKanbanSubTasksProps) => {
    const { __ } = useI18N();
    const { projectId, slug } = useCurrentProject();
    const [open, setOpen] = React.useState(false);
    // Loaded on first opening, then kept up to date.
    const { add, error, load, subTasks, toggle } = useSubTasks({
        onParentChanged,
        task,
    });

    // Changed by anyone, once loaded: read again.
    const changed = useBurst(() => {
        if (subTasks) load();
    });
    useTaskEvents(projectId, (event) => {
        if (event.parentTask === task.id) changed();
    });
    useMissedChanges(changed);

    const changeOpen = (next: boolean) => {
        setOpen(next);
        if (next && (!subTasks || error)) load();
    };

    const progress = subTasks ? subTaskProgress(subTasks) : subTaskCounts(task);

    return (
        <Popover open={open} onOpenChange={changeOpen}>
            <PopoverTrigger asChild>
                <button
                    aria-label={__(
                        '%d of %d subtasks done: show them',
                        progress.done,
                        progress.total,
                    )}
                    className={cn(
                        'border',
                        'flex',
                        'hover:bg-muted',
                        'hover:text-foreground',
                        'items-center',
                        'px-1.5',
                        'py-0.5',
                        'rounded-full',
                        'shrink-0',
                    )}
                    data-slot="kanban-sub-tasks"
                    type="button"
                    onClick={(e) => {
                        // Not a click on the card's link. Prevented, the
                        // trigger no longer opens it: opened here.
                        e.preventDefault();
                        e.stopPropagation();
                        changeOpen(!open);
                    }}
                    onKeyDown={stop}
                    onPointerDown={stop}
                >
                    <SubTaskProgress
                        done={progress.done}
                        total={progress.total}
                    />
                </button>
            </PopoverTrigger>
            <PopoverContent
                align="start"
                className={cn('p-2', 'w-80')}
                // Portaled, its events still bubble to the card in React.
                onClick={stop}
                onKeyDown={stop}
                onPointerDown={stop}
            >
                <SubTaskChecklist
                    error={error}
                    renderName={(t) => (
                        <Link
                            className={cn('hover:underline')}
                            to={taskPath(slug, t.number)}
                        >
                            {t.name}
                        </Link>
                    )}
                    subTasks={subTasks}
                    onAdd={add}
                    onToggle={toggle}
                />
            </PopoverContent>
        </Popover>
    );
};
