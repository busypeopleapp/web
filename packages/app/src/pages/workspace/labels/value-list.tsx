import * as React from 'react';

import type {
    ILabelCategoryValues,
    ILabelValue,
} from '@busypeople/lib/labels/types';
import { LabelChip } from '@busypeople/ui/components/label-chip';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import {
    closestCenter,
    DndContext,
    type DragEndEvent,
    KeyboardSensor,
    PointerSensor,
    useSensor,
    useSensors,
} from '@dnd-kit/core';
import {
    arrayMove,
    SortableContext,
    sortableKeyboardCoordinates,
    useSortable,
    verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical } from 'lucide-react';

type Value = ILabelCategoryValues['values'][number];

interface IValueListProps {
    /** The values' actions at the end of each row (edit, delete…). */
    actions?: (value: Value) => React.ReactNode;
    /** Reordered by admins; else only shown. */
    canManage: boolean;
    /** Its values, by position. */
    category: ILabelCategoryValues;
    /**
     * A value moved to a position: saved by the caller. The list shows
     * the new order at once, and goes back if this rejects.
     */
    onMove: (value: ILabelValue, position: number) => Promise<void>;
}

/**
 * A category's values in their order, which decides how selects list them
 * and how an item's values read: admins drag them by their handle (or move
 * them with the keyboard: space, the arrows, space). Each with how many
 * items carry it, when known.
 */
export function ValueList({
    actions,
    canManage,
    category,
    onMove,
}: IValueListProps) {
    const { __, __n } = useI18N();
    const given = category.values.map((v) => v.id);
    // Moved here first, until the server's order comes back.
    const [moved, setMoved] = React.useState<null | string[]>(null);
    const [seen, setSeen] = React.useState(given.join());
    if (seen !== given.join()) {
        setSeen(given.join());
        setMoved(null);
    }
    const order = moved ?? given;
    const byId = new Map(category.values.map((v) => [v.id, v]));

    const sensors = useSensors(
        useSensor(PointerSensor),
        useSensor(KeyboardSensor, {
            coordinateGetter: sortableKeyboardCoordinates,
        }),
    );

    const onDragEnd = ({ active, over }: DragEndEvent) => {
        if (!over || active.id === over.id) return;
        const from = order.indexOf(String(active.id));
        const to = order.indexOf(String(over.id));
        const value = byId.get(String(active.id));
        if (from < 0 || to < 0 || !value) return;
        setMoved(arrayMove(order, from, to));
        onMove(value, to).catch(() => setMoved(null));
    };

    return (
        <ol
            aria-label={__('Values of %s', category.name)}
            className={cn('flex', 'flex-col', 'gap-0.5')}
            data-slot="label-value-list"
        >
            <DndContext
                collisionDetection={closestCenter}
                sensors={sensors}
                onDragEnd={onDragEnd}
            >
                <SortableContext
                    disabled={!canManage}
                    items={order}
                    strategy={verticalListSortingStrategy}
                >
                    {order.map((id) => {
                        const value = byId.get(id);
                        if (!value) return null;
                        return (
                            <ValueRow
                                actions={actions?.(value)}
                                canManage={canManage}
                                category={category}
                                count={
                                    value.count === undefined ||
                                    value.count === null
                                        ? undefined
                                        : __n(
                                              '%d item',
                                              '%d items',
                                              value.count,
                                              value.count,
                                          )
                                }
                                key={id}
                                value={value}
                            />
                        );
                    })}
                </SortableContext>
            </DndContext>
            {order.length === 0 && (
                <li className={cn('px-2', 'text-muted-foreground', 'text-sm')}>
                    {__('No value yet.')}
                </li>
            )}
        </ol>
    );
}

function ValueRow({
    actions,
    canManage,
    category,
    count,
    value,
}: {
    actions?: React.ReactNode;
    canManage: boolean;
    category: ILabelCategoryValues;
    count?: string;
    value: Value;
}) {
    const { __ } = useI18N();
    const {
        attributes,
        isDragging,
        listeners,
        setActivatorNodeRef,
        setNodeRef,
        transform,
        transition,
    } = useSortable({ disabled: !canManage, id: value.id });

    return (
        <li
            className={cn(
                'bg-background',
                'flex',
                'gap-2',
                'items-center',
                'px-2',
                'py-1',
                'rounded-md',
                'text-sm',

                isDragging && 'relative',
                isDragging && 'shadow-md',
                isDragging && 'z-10',
            )}
            data-slot="label-value-row"
            ref={setNodeRef}
            style={{
                transform: CSS.Translate.toString(transform),
                transition,
            }}
        >
            {canManage && (
                <button
                    aria-label={__('Move %s', value.name)}
                    className={cn('cursor-grab', 'text-muted-foreground')}
                    ref={setActivatorNodeRef}
                    type="button"
                    {...attributes}
                    {...listeners}
                >
                    <GripVertical aria-hidden className={cn('size-4')} />
                </button>
            )}
            <LabelChip label={{ category, value }} />
            {value.description && (
                <span
                    className={cn(
                        'min-w-0',
                        'text-muted-foreground',
                        'text-xs',
                        'truncate',
                    )}
                >
                    {value.description}
                </span>
            )}
            <span
                className={cn(
                    'ml-auto',
                    'shrink-0',
                    'tabular-nums',
                    'text-muted-foreground',
                    'text-xs',
                )}
            >
                {count}
            </span>
            {actions}
        </li>
    );
}
