import { useEffect, useRef, useState } from 'react';

import { KanbanCard } from '@busypeople/app/pages/workspace/projects/kanban/card';
import {
    acceptsDrop,
    type DropState,
    type Task,
} from '@busypeople/app/pages/workspace/projects/kanban/rules';
import type { IColumnLoad } from '@busypeople/app/pages/workspace/projects/kanban/use-columns';
import { CompletingStatusIcon } from '@busypeople/app/pages/workspace/projects/status-completes';
import { Button } from '@busypeople/ui/components/button';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { useDroppable } from '@dnd-kit/core';
import {
    SortableContext,
    verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { FolderTree } from 'lucide-react';

/**
 * A scrolling element, and whether it shows a scrollbar that takes room
 * (overlay scrollbars, like macOS's default, don't). Follows size changes
 * of the element and its content.
 */
function useScrollbarRoom<T extends HTMLElement>() {
    const ref = useRef<T>(null);
    const [scrollbar, setScrollbar] = useState(false);

    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const check = () => setScrollbar(el.offsetWidth > el.clientWidth);
        const observer = new ResizeObserver(check);
        observer.observe(el);
        for (const child of el.children) observer.observe(child);
        check();
        return () => observer.disconnect();
    }, []);

    return { ref, scrollbar };
}

interface IKanbanColumnProps {
    /** Status color, as a CSS color. */
    color?: string;
    /** Column id: the status id, or TODO_COLUMN. */
    column: string;
    /** The status completes the tasks that reach it. */
    completes?: boolean;
    /** How the column reacts to the card being dragged. */
    dropState: DropState;
    /** A status of the project's group, which the project uses. */
    fromGroup?: boolean;
    /** Loading state of the column; undefined before the first load. */
    load: IColumnLoad | undefined;
    luxonLocale: string | undefined;
    /** Task being saved to its new place, if any. */
    movingTaskId: string | null;
    name: string;
    /** Opens the task panel of a card. */
    onOpenTask: (task: Task) => void;
    onShowMore: () => void;
    /** A card's task changed from the card (its parent completed…). */
    onTaskChanged: (task: Task) => void;
    /** The column's tasks, in manual order. */
    tasks: Task[];
    workspaceId: string;
}

/**
 * A board column: the open top-level tasks of one status (or of Todo), in
 * manual order, with "Show more" for long columns. A status that completes
 * its tasks is ticked, and shows its completed tasks too.
 *
 * Cards can be dragged to another place in the column, or to another column.
 * While a card is dragged, the column is highlighted when it is a possible
 * new status, and faded (refusing the drop) when it is not (see `canMove` in
 * `rules.ts`). The column itself is also a drop target, so a card can be
 * dropped in an empty column or below the last card.
 */
export const KanbanColumn = ({
    color,
    column,
    completes = false,
    dropState,
    fromGroup = false,
    load,
    luxonLocale,
    movingTaskId,
    name,
    onOpenTask,
    onShowMore,
    onTaskChanged,
    tasks,
    workspaceId,
}: IKanbanColumnProps) => {
    const { __ } = useI18N();
    const accepting = acceptsDrop(dropState);

    const { isOver, setNodeRef } = useDroppable({
        disabled: !accepting,
        id: column,
    });

    const count = load?.hasMore ? `${tasks.length}+` : tasks.length;
    const { ref: listRef, scrollbar } = useScrollbarRoom<HTMLDivElement>();

    return (
        <section
            aria-label={name}
            className={cn(
                'flex',
                'flex-col',
                'gap-2',
                // As tall as its cards, at most the board's height: the
                // cards scroll inside.
                'max-h-full',
                'min-h-0',
                'p-2',
                'rounded-lg',
                'shrink-0',
                'transition-[opacity,box-shadow,background-color]',
                'w-72',

                // A light tint of the status color (12%), or the neutral
                // background for columns without a color (Todo).
                color
                    ? 'bg-[color-mix(in_oklab,var(--column-color)_12%,transparent)]'
                    : 'bg-muted/50',
                // Possible new status: outlined, stronger under the pointer.
                dropState === 'allowed' && [
                    'bg-primary/5',
                    'ring-2',
                    'ring-primary/40',
                ],
                dropState === 'allowed' &&
                    isOver && ['bg-primary/10', 'ring-primary'],
                // Forbidden new status: faded, refuses the drop.
                dropState === 'forbidden' && [
                    'cursor-not-allowed',
                    'opacity-40',
                ],
            )}
            data-drop-state={dropState}
            ref={setNodeRef}
            style={
                color
                    ? ({ '--column-color': color } as React.CSSProperties)
                    : undefined
            }
        >
            <header
                className={cn(
                    'flex',
                    'gap-2',
                    'items-center',
                    'px-1',
                    'text-sm',
                )}
            >
                {color && (
                    <span
                        aria-hidden="true"
                        className={cn('rounded-full', 'shrink-0', 'size-2')}
                        style={{ backgroundColor: color }}
                    />
                )}
                <h2 className={cn('font-medium', 'truncate')}>{name}</h2>
                {fromGroup && (
                    <FolderTree
                        aria-label={__('A status of the group')}
                        className={cn(
                            'shrink-0',
                            'size-3.5',
                            'text-muted-foreground',
                        )}
                        data-slot="status-from-group"
                        role="img"
                    >
                        <title>{__('A status of the group')}</title>
                    </FolderTree>
                )}
                {completes && (
                    <CompletingStatusIcon data-slot="column-completes" />
                )}
                <span className={cn('ml-auto', 'text-muted-foreground')}>
                    {load && !load.loading ? count : ''}
                </span>
            </header>
            {load?.error && (
                <p className={cn('px-1', 'text-destructive', 'text-sm')}>
                    {__('Failed to load tasks.')}
                </p>
            )}
            {load && !load.loading && !load.error && tasks.length === 0 && (
                <p className={cn('px-1', 'text-muted-foreground', 'text-sm')}>
                    {__('No tasks.')}
                </p>
            )}
            {/* The list reaches 4px into the column's padding, room for the
                cards' focus rings. While it scrolls, its right padding keeps
                the usual 8px between the cards and a scrollbar that takes
                room, which then sits in the column's padding. */}
            <div
                className={cn(
                    '-mx-1',
                    'flex',
                    'flex-col',
                    'gap-2',
                    'min-h-0',
                    'overflow-y-auto',
                    'px-1',
                    'py-0.5',
                    'scrollbar-thin',

                    scrollbar && 'pr-2',
                )}
                data-scrollbar={scrollbar || undefined}
                ref={listRef}
            >
                <SortableContext
                    items={tasks.map((t) => t.id)}
                    strategy={verticalListSortingStrategy}
                >
                    <ul className={cn('flex', 'flex-col', 'gap-2')}>
                        {tasks.map((task) => (
                            <KanbanCard
                                accepting={accepting}
                                column={column}
                                key={task.id}
                                luxonLocale={luxonLocale}
                                moving={task.id === movingTaskId}
                                task={task}
                                workspaceId={workspaceId}
                                onOpen={onOpenTask}
                                onTaskChanged={onTaskChanged}
                            />
                        ))}
                    </ul>
                </SortableContext>
                {load?.hasMore && (
                    <Button
                        disabled={load.loading}
                        size="sm"
                        variant="ghost"
                        onClick={onShowMore}
                    >
                        {__('Show more')}
                    </Button>
                )}
            </div>
        </section>
    );
};
