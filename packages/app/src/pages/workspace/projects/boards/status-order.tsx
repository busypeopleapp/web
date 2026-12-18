import type React from 'react';

import type { Status } from '@busypeople/app/pages/workspace/projects/kanban/rules';
import { Checkbox } from '@busypeople/ui/components/checkbox';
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

interface IStatusOrderProps {
    disabled?: boolean;
    onChange: (statuses: string[]) => void;
    /** Every status of the project, in workflow order. */
    statuses: Status[];
    /** Active statuses, in display order. */
    value: string[];
}

/**
 * Picks a board's active status columns and their order: checked statuses
 * come first, in display order, and can be dragged by their handle (or moved
 * with the keyboard) to reorder them. Unchecked statuses follow, in workflow
 * order.
 */
export const StatusOrder = ({
    disabled,
    onChange,
    statuses,
    value,
}: IStatusOrderProps) => {
    const byId = new Map(statuses.map((s) => [s.id, s]));
    const active = value.filter((id) => byId.has(id));
    const inactive = statuses.filter((s) => !active.includes(s.id));

    const sensors = useSensors(
        useSensor(PointerSensor),
        useSensor(KeyboardSensor, {
            coordinateGetter: sortableKeyboardCoordinates,
        }),
    );

    const onDragEnd = ({ active: dragged, over }: DragEndEvent) => {
        if (!over || dragged.id === over.id) return;
        const from = active.indexOf(String(dragged.id));
        const to = active.indexOf(String(over.id));
        if (from < 0 || to < 0) return;
        onChange(arrayMove(active, from, to));
    };

    return (
        <div className={cn('flex', 'flex-col', 'gap-1')}>
            <DndContext
                collisionDetection={closestCenter}
                sensors={sensors}
                onDragEnd={onDragEnd}
            >
                <SortableContext
                    disabled={disabled}
                    items={active}
                    strategy={verticalListSortingStrategy}
                >
                    {active.map((id) => (
                        <SortableStatus
                            disabled={disabled}
                            key={id}
                            status={byId.get(id) as Status}
                            onUncheck={() =>
                                onChange(active.filter((x) => x !== id))
                            }
                        />
                    ))}
                </SortableContext>
            </DndContext>
            {inactive.map((s) => (
                <StatusRow
                    checked={false}
                    disabled={disabled}
                    key={s.id}
                    status={s}
                    onCheckedChange={() => onChange([...active, s.id])}
                />
            ))}
        </div>
    );
};

interface ISortableStatusProps {
    disabled?: boolean;
    onUncheck: () => void;
    status: Status;
}

const SortableStatus = ({
    disabled,
    onUncheck,
    status,
}: ISortableStatusProps) => {
    const { __ } = useI18N();
    const {
        attributes,
        isDragging,
        listeners,
        setActivatorNodeRef,
        setNodeRef,
        transform,
        transition,
    } = useSortable({ disabled, id: status.id });

    return (
        <StatusRow
            checked
            disabled={disabled}
            handle={
                <button
                    aria-label={__('Reorder %s', status.name)}
                    className={cn(
                        'cursor-grab',
                        'disabled:cursor-not-allowed',
                        'disabled:opacity-50',
                        'text-muted-foreground',
                    )}
                    disabled={disabled}
                    ref={setActivatorNodeRef}
                    type="button"
                    {...attributes}
                    {...listeners}
                >
                    <GripVertical className={cn('size-4')} />
                </button>
            }
            isDragging={isDragging}
            nodeRef={setNodeRef}
            status={status}
            style={{
                transform: CSS.Translate.toString(transform),
                transition,
            }}
            onCheckedChange={onUncheck}
        />
    );
};

interface IStatusRowProps {
    checked: boolean;
    disabled?: boolean;
    /** Drag handle, for active statuses. */
    handle?: React.ReactNode;
    isDragging?: boolean;
    nodeRef?: (node: HTMLElement | null) => void;
    onCheckedChange: () => void;
    status: Status;
    style?: React.CSSProperties;
}

const StatusRow = ({
    checked,
    disabled,
    handle,
    isDragging,
    nodeRef,
    onCheckedChange,
    status,
    style,
}: IStatusRowProps) => (
    <div
        className={cn(
            'bg-background',
            'flex',
            'gap-2',
            'items-center',
            'px-2',
            'py-1.5',
            'rounded-md',
            'text-sm',

            isDragging && 'relative',
            isDragging && 'shadow-md',
            isDragging && 'z-10',
        )}
        ref={nodeRef}
        style={style}
    >
        <span className={cn('flex', 'justify-center', 'w-4')}>{handle}</span>
        <Checkbox
            aria-label={status.name}
            checked={checked}
            disabled={disabled}
            onCheckedChange={onCheckedChange}
        />
        {status.color && (
            <span
                className={cn('rounded-full', 'shrink-0', 'size-2.5')}
                style={{ backgroundColor: status.color }}
            />
        )}
        <span className={cn('truncate')}>{status.name}</span>
    </div>
);
