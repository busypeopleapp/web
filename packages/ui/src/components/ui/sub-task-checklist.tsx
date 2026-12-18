import * as React from 'react';

import {
    type ISubTaskLike,
    isSubTaskDone,
    splitSubTasks,
} from '@busypeople/lib/projects/sub-tasks';
import { Badge } from '@busypeople/ui/components/badge';
import { Checkbox } from '@busypeople/ui/components/checkbox';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import { SubTaskQuickAdd } from '@busypeople/ui/components/sub-tasks';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

/** What the checklist shows of a subtask. */
interface IChecklistSubTask extends ISubTaskLike {
    id: string;
    name: string;
    number: number;
}

interface ISubTaskChecklistProps<T extends IChecklistSubTask> {
    className?: string;
    /** The subtasks could not be loaded. */
    error?: boolean;
    /** The place it is shown in has its own "Subtasks" title. */
    hideTitle?: boolean;
    /** Adds a subtask; none: no "Add a subtask". */
    onAdd?: (name: string) => Promise<void>;
    /**
     * Ticks or unticks a subtask (unticking a closed one reopens it); none:
     * the boxes can't be changed.
     */
    onToggle?: (task: T, done: boolean) => Promise<void>;
    /** A subtask's name, as a link to open it; its plain name otherwise. */
    renderName?: (task: T) => React.ReactNode;
    /** The parent's subtasks in their order; loading while undefined. */
    subTasks: readonly T[] | undefined;
}

/**
 * A parent's subtasks as a checklist (the board card's popover, the
 * task panel): tick one, open one, or add one. The open ones come first.
 * Only shown in a read-only workspace.
 */
function SubTaskChecklist<T extends IChecklistSubTask>({
    className,
    error,
    hideTitle,
    onAdd: onAddProp,
    onToggle: onToggleProp,
    renderName,
    subTasks,
}: ISubTaskChecklistProps<T>) {
    const { __, __p } = useI18N();
    // A read-only workspace: the boxes are off, nothing is added.
    const { readOnly } = useWorkspaceState();
    const onAdd = readOnly ? undefined : onAddProp;
    const onToggle = readOnly ? undefined : onToggleProp;
    // The subtasks being saved: their box waits.
    const [saving, setSaving] = React.useState<ReadonlySet<string>>(
        () => new Set(),
    );
    const toggle = async (task: T, done: boolean) => {
        if (!onToggle) return;
        setSaving((s) => new Set(s).add(task.id));
        try {
            await onToggle(task, done);
        } finally {
            setSaving((s) => {
                const next = new Set(s);
                next.delete(task.id);
                return next;
            });
        }
    };
    const { done, open } = splitSubTasks(subTasks ?? []);

    return (
        <div
            className={cn(
                'flex',
                'flex-col',
                'gap-1',
                'text-sm',

                className,
            )}
            data-slot="sub-task-checklist"
        >
            {!hideTitle && (
                <span
                    className={cn(
                        'font-medium',
                        'px-1',
                        'text-muted-foreground',
                        'text-xs',
                    )}
                >
                    {__('Subtasks')}
                </span>
            )}
            {error ? (
                <span className={cn('px-1', 'text-destructive', 'text-xs')}>
                    {__('Failed to load subtasks.')}
                </span>
            ) : !subTasks ? (
                <div className={cn('flex', 'flex-col', 'gap-2', 'p-1')}>
                    <Skeleton className={cn('h-4', 'w-48')} />
                    <Skeleton className={cn('h-4', 'w-40')} />
                </div>
            ) : (
                <ul className={cn('flex', 'flex-col')}>
                    {[...open, ...done].map((t) => {
                        const isDone = isSubTaskDone(t);
                        return (
                            <li
                                className={cn(
                                    'flex',
                                    'gap-2',
                                    'hover:bg-muted/60',
                                    'items-center',
                                    'px-1',
                                    'py-1',
                                    'rounded-md',
                                )}
                                key={t.id}
                            >
                                <Checkbox
                                    aria-label={
                                        isDone
                                            ? __('Reopen #%d', t.number)
                                            : __('Complete #%d', t.number)
                                    }
                                    checked={isDone}
                                    disabled={
                                        !onToggle ||
                                        saving.has(t.id) ||
                                        !!t.archived_at
                                    }
                                    onCheckedChange={(c) =>
                                        void toggle(t, c === true)
                                    }
                                />
                                <span
                                    className={cn(
                                        'flex-1',
                                        'min-w-0',
                                        'truncate',

                                        isDone && [
                                            'line-through',
                                            'text-muted-foreground',
                                        ],
                                    )}
                                >
                                    {renderName ? renderName(t) : t.name}
                                </span>
                                {t.closed && (
                                    <Badge
                                        className={cn('shrink-0')}
                                        variant="outline"
                                    >
                                        {__p('task-state', 'Closed')}
                                    </Badge>
                                )}
                                <span
                                    className={cn(
                                        'shrink-0',
                                        'tabular-nums',
                                        'text-muted-foreground',
                                        'text-xs',
                                    )}
                                >
                                    {__('#%d', t.number)}
                                </span>
                            </li>
                        );
                    })}
                </ul>
            )}
            {onAdd && !error && subTasks && <SubTaskQuickAdd onAdd={onAdd} />}
        </div>
    );
}

export {
    SubTaskChecklist,
    type IChecklistSubTask,
    type ISubTaskChecklistProps,
};
