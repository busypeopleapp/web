import { useLayoutEffect } from 'react';

import {
    AlertDialog,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@busypeople/ui/components/alert-dialog';
import { Button } from '@busypeople/ui/components/button';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useReturnFocus from '@busypeople/ui/hooks/use-return-focus';
import { cn } from '@busypeople/ui/lib/utils';

/** A subtask named in the question. */
export interface ICompleteParentSubTask {
    id: string;
    name: string;
    number: number;
}

/** A task to complete that still has open subtasks. */
export interface ICompleteParent {
    id: string;
    name: string;
    number: number;
    /** How many of its subtasks are open. */
    openCount: number;
    /** Its open subtasks, when known: listed for a single task. */
    openSubTasks?: ICompleteParentSubTask[];
}

interface ICompleteParentDialogProps {
    /**
     * What is asked about: completing (the default) or closing the task(s),
     * done without being completed.
     */
    action?: 'close' | 'complete';
    /**
     * How many tasks are completed in all, these parents included (a bulk
     * completion also has tasks without open subtasks). Defaults to the
     * parents' count.
     */
    count?: number;
    /** The answer: complete the open subtasks too, or only the task(s). */
    onChoose: (withSubTasks: boolean) => void;
    onOpenChange: (open: boolean) => void;
    open: boolean;
    parents: ICompleteParent[];
}

/** Open subtasks listed by name before "and 3 more". */
const LISTED_MAX = 5;

/**
 * Asks, before completing or closing a task whose subtasks are still
 * open: "Only #120", or "Complete all 3" ("Close all 3"): the task and its
 * open subtasks. Closing the dialog changes nothing.
 */
export function CompleteParentDialog({
    action = 'complete',
    count,
    onChoose,
    onOpenChange,
    open,
    parents,
}: ICompleteParentDialogProps) {
    const { __, __n } = useI18N();
    // Opened from a page's button, not from a trigger of its own: the focus
    // goes back there once it closes…
    useReturnFocus(open);
    // …and leaves it as it opens, before the dialog hides the rest of the
    // page (`aria-hidden`), which a focused element would keep from
    // assistive technologies (a console warning).
    useLayoutEffect(() => {
        if (!open) return;
        const active = document.activeElement;
        if (active instanceof HTMLElement) active.blur();
    }, [open]);
    const tasks = count ?? parents.length;
    const openCount = parents.reduce((n, p) => n + p.openCount, 0);
    const single = tasks === 1 && parents.length === 1 ? parents[0] : null;
    const listed = single?.openSubTasks?.slice(0, LISTED_MAX) ?? [];
    const more = single ? single.openCount - listed.length : 0;

    const closing = action === 'close';

    const choose = (withSubTasks: boolean) => {
        onChoose(withSubTasks);
        onOpenChange(false);
    };

    return (
        <AlertDialog open={open} onOpenChange={onOpenChange}>
            <AlertDialogContent
                className={cn('sm:max-w-md')}
                data-slot="complete-parent-dialog"
            >
                <AlertDialogHeader>
                    <AlertDialogTitle>
                        {closing
                            ? single
                                ? __(
                                      'Close #%1$d %2$s?',
                                      single.number,
                                      single.name,
                                  )
                                : __n(
                                      'Close %d task?',
                                      'Close %d tasks?',
                                      tasks,
                                      tasks,
                                  )
                            : single
                              ? __(
                                    'Complete #%1$d %2$s?',
                                    single.number,
                                    single.name,
                                )
                              : __n(
                                    'Complete %d task?',
                                    'Complete %d tasks?',
                                    tasks,
                                    tasks,
                                )}
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                        {single
                            ? listed.length > 0
                                ? __n(
                                      '%d of its subtasks is still open:',
                                      '%d of its subtasks are still open:',
                                      openCount,
                                      openCount,
                                  )
                                : __n(
                                      '%d of its subtasks is still open.',
                                      '%d of its subtasks are still open.',
                                      openCount,
                                      openCount,
                                  )
                            : __n(
                                  '%d of their subtasks is still open.',
                                  '%d of their subtasks are still open.',
                                  openCount,
                                  openCount,
                              )}
                    </AlertDialogDescription>
                </AlertDialogHeader>
                {listed.length > 0 && (
                    // min-w-0: a grid item, it would otherwise widen the
                    // dialog to its longest name instead of truncating it.
                    <ul
                        className={cn(
                            'flex',
                            'flex-col',
                            'gap-1',
                            'min-w-0',
                            'text-sm',
                        )}
                    >
                        {listed.map((t) => (
                            <li
                                className={cn('flex', 'gap-2', 'min-w-0')}
                                key={t.id}
                            >
                                <span
                                    className={cn(
                                        'text-muted-foreground',
                                        'tabular-nums',
                                        'shrink-0',
                                    )}
                                >
                                    {`#${t.number}`}
                                </span>
                                <span className={cn('truncate')}>{t.name}</span>
                            </li>
                        ))}
                        {more > 0 && (
                            <li className={cn('text-muted-foreground')}>
                                {__n('and %d more', 'and %d more', more, more)}
                            </li>
                        )}
                    </ul>
                )}
                <AlertDialogFooter>
                    <Button variant="outline" onClick={() => choose(false)}>
                        {single
                            ? __('Only #%d', single.number)
                            : __('Only the selected tasks')}
                    </Button>
                    <Button onClick={() => choose(true)}>
                        {closing
                            ? __('Close all %d', tasks + openCount)
                            : __('Complete all %d', tasks + openCount)}
                    </Button>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}
