import * as React from 'react';
import { useForm } from 'react-hook-form';

import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import {
    type ISubTaskLike,
    splitSubTasks,
} from '@busypeople/lib/projects/sub-tasks';
import { Form, FormField, FormRootError } from '@busypeople/ui/components/form';
import { Input } from '@busypeople/ui/components/input';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import {
    subTaskQuickAddSchema,
    type SubTaskQuickAddValues,
} from '@busypeople/ui/lib/sub-tasks';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { ChevronRight, Plus } from 'lucide-react';

/** The ring's radius, in its 36×36 box. */
const RING_RADIUS = 14;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

interface ISubTaskProgressProps {
    className?: string;
    /** Subtasks done; unknown: the ring stays empty, the total alone. */
    done?: number;
    total: number;
}

/**
 * A parent's progress: a ring filling as its subtasks are done, and
 * `done/total`.
 */
function SubTaskProgress({ className, done, total }: ISubTaskProgressProps) {
    const { __, __n } = useI18N();
    const filled =
        done !== undefined && total > 0
            ? (RING_LENGTH * Math.min(done, total)) / total
            : 0;
    return (
        <span
            aria-label={
                done === undefined
                    ? __n('%d subtask', '%d subtasks', total, total)
                    : __('%d of %d subtasks done', done, total)
            }
            className={cn(
                'gap-1.5',
                'inline-flex',
                'items-center',
                'tabular-nums',
                'text-xs',

                className,
            )}
            data-slot="sub-task-progress"
            role="img"
        >
            <svg
                aria-hidden
                className={cn('-rotate-90', 'shrink-0', 'size-4')}
                viewBox="0 0 36 36"
            >
                <circle
                    className={cn('fill-none', 'stroke-muted')}
                    cx="18"
                    cy="18"
                    r={RING_RADIUS}
                    strokeWidth="5"
                />
                {filled > 0 && (
                    <circle
                        className={cn('fill-none', 'stroke-primary')}
                        cx="18"
                        cy="18"
                        r={RING_RADIUS}
                        strokeDasharray={`${filled} ${RING_LENGTH}`}
                        strokeLinecap="round"
                        strokeWidth="5"
                    />
                )}
            </svg>
            <span aria-hidden>
                {done === undefined ? total : __('%d/%d', done, total)}
            </span>
        </span>
    );
}

interface ISubTaskFoldButtonProps {
    className?: string;
    /** The parent's number, for the button's name. */
    number: number;
    onToggle: () => void;
    open: boolean;
}

/** The chevron folding or unfolding a parent's subtasks. */
function SubTaskFoldButton({
    className,
    number,
    onToggle,
    open,
}: ISubTaskFoldButtonProps) {
    const { __ } = useI18N();
    return (
        <button
            aria-expanded={open}
            aria-label={
                open
                    ? __('Fold the subtasks of #%d', number)
                    : __('Unfold the subtasks of #%d', number)
            }
            className={cn(
                'flex',
                'hover:bg-muted',
                'items-center',
                'justify-center',
                'rounded',
                'size-5',
                'text-muted-foreground',

                className,
            )}
            data-slot="sub-task-fold"
            type="button"
            onClick={onToggle}
        >
            <ChevronRight
                className={cn(
                    'size-3.5',
                    'transition-transform',

                    open && 'rotate-90',
                )}
            />
        </button>
    );
}

interface ISubTaskRailProps {
    /** Where the rail runs, in its positioned cell (`left-…`). */
    className?: string;
    /** The group's last row: the rail stops at its elbow. */
    end?: boolean;
}

/**
 * The thread line subtasks hang from: a rail down the cell, and an elbow
 * to the row. Its cell must be positioned (`relative`).
 */
function SubTaskRail({ className, end }: ISubTaskRailProps) {
    return (
        <span
            aria-hidden
            className={cn(
                'absolute',
                'inset-y-0',
                'pointer-events-none',
                'w-3.5',

                className,
            )}
            data-slot="sub-task-rail"
        >
            <span
                className={cn(
                    'absolute',
                    'bg-border',
                    'left-0',
                    'top-0',
                    'w-0.5',

                    end ? 'h-1/2' : 'h-full',
                )}
            />
            <span
                className={cn(
                    'absolute',
                    'bg-border',
                    'h-0.5',
                    'left-0',
                    'rounded-r-full',
                    'top-1/2',
                    'w-3.5',
                )}
            />
        </span>
    );
}

interface ISubTaskQuickAddProps {
    className?: string;
    /** Creates the subtask; a rejection is shown under the field. */
    onAdd: (name: string) => Promise<void>;
}

/**
 * "+ Add a subtask": a name, Enter, and the next one. Escape, or Enter on
 * an empty name, puts the button back.
 */
function SubTaskQuickAdd({ className, onAdd }: ISubTaskQuickAddProps) {
    const { __ } = useI18N();
    const [adding, setAdding] = React.useState(false);
    const formRef = React.useRef<HTMLFormElement>(null);
    const form = useForm<SubTaskQuickAddValues>({
        defaultValues: { name: '' },
        resolver: zodResolver(subTaskQuickAddSchema),
    });

    const close = () => {
        form.reset({ name: '' });
        setAdding(false);
    };

    const add = async (values: SubTaskQuickAddValues) => {
        try {
            await onAdd(values.name.trim());
            form.reset({ name: '' });
            // Ready for the next one.
            formRef.current?.querySelector('input')?.focus();
        } catch (err) {
            if (!setServiceErrors(form, err)) {
                form.setError('root', {
                    message: __('Failed to create subtask.'),
                });
            }
        }
    };

    if (!adding) {
        return (
            <button
                className={cn(
                    'flex',
                    'gap-1.5',
                    'hover:bg-muted',
                    'hover:text-foreground',
                    'items-center',
                    'px-1.5',
                    'py-1',
                    'rounded-md',
                    'text-muted-foreground',
                    'text-xs',

                    className,
                )}
                data-slot="sub-task-quick-add"
                type="button"
                onClick={() => setAdding(true)}
            >
                <Plus className={cn('size-3.5')} />
                {__('Add a subtask')}
            </button>
        );
    }

    return (
        <Form
            className={cn('flex', 'flex-col', 'gap-1', className)}
            data-slot="sub-task-quick-add"
            form={form}
            ref={formRef}
            onSubmit={add}
        >
            <FormField
                control={form.control}
                label={__('Subtask name')}
                labelClassName={cn('sr-only')}
                name="name"
            >
                {({ field, id, invalid }) => (
                    <Input
                        {...field}
                        aria-invalid={invalid}
                        autoFocus
                        className={cn('h-7', 'text-sm')}
                        id={id}
                        placeholder={__('Subtask name, then Enter')}
                        onKeyDown={(e) => {
                            // Not a move in the list it sits in.
                            e.stopPropagation();
                            if (e.key === 'Escape') {
                                e.preventDefault();
                                close();
                            } else if (
                                e.key === 'Enter' &&
                                field.value.trim() === ''
                            ) {
                                e.preventDefault();
                                close();
                            }
                        }}
                    />
                )}
            </FormField>
            <FormRootError />
        </Form>
    );
}

interface ISubTaskGroupProps<T extends ISubTaskLike & { id: string }> {
    /** The table's column count: the group's own rows span it. */
    columnCount: number;
    /** The done subtasks are shown, not folded into "3 done". */
    doneShown: boolean;
    /**
     * Subtasks a filter left out: "2 other subtasks don't match: show
     * them", `onShow` showing them all.
     */
    hidden?: { count: number; onShow: () => void };
    /** Adds a subtask; none: no "Add a subtask" row. */
    onAdd?: (name: string) => Promise<void>;
    onDoneShownChange: (shown: boolean) => void;
    /** Where the rail runs in the first cell (`left-…`). */
    railClassName?: string;
    /**
     * A subtask's row (a `<tr>`), its first cell positioned with a
     * {@link SubTaskRail}, ending it on the group's last row.
     */
    renderRow: (task: T, last: boolean) => React.ReactNode;
    /** The parent's subtasks, in their order. */
    subTasks: readonly T[];
}

/**
 * A parent's subtasks under its row, on a thread line: the open ones,
 * then the done ones folded into "3 done", then "+ Add a subtask".
 */
function SubTaskGroup<T extends ISubTaskLike & { id: string }>({
    columnCount,
    doneShown,
    hidden,
    onAdd: onAddProp,
    onDoneShownChange,
    railClassName,
    renderRow,
    subTasks,
}: ISubTaskGroupProps<T>) {
    const { __n, __np } = useI18N();
    // No "Add a subtask" in a read-only workspace.
    const { readOnly } = useWorkspaceState();
    const onAdd = readOnly ? undefined : onAddProp;
    const { done, open } = splitSubTasks(subTasks);
    const hasDoneRow = done.length > 0;
    const hasHiddenRow = !!hidden && hidden.count > 0;
    // The rail ends on the group's last row: "Add a subtask", else "2
    // other subtasks…", else the last done subtask shown, else "3 done",
    // else the last open one.
    const doneRowEnds = !onAdd && !hasHiddenRow && hasDoneRow && !doneShown;
    const lastId =
        onAdd || hasHiddenRow
            ? null
            : hasDoneRow
              ? doneShown
                  ? done[done.length - 1]!.id
                  : null
              : (open[open.length - 1]?.id ?? null);
    const doneRow = hasDoneRow && (
        <tr className={cn('bg-muted/20', 'border-b', 'h-9')}>
            <td className={cn('relative')}>
                <SubTaskRail className={railClassName} end={doneRowEnds} />
            </td>
            <td className={cn('px-3', 'py-1')} colSpan={columnCount - 1}>
                <button
                    aria-expanded={doneShown}
                    className={cn(
                        'flex',
                        'gap-1',
                        'hover:bg-muted',
                        'hover:text-foreground',
                        'items-center',
                        'px-1.5',
                        'py-1',
                        'rounded-md',
                        'text-muted-foreground',
                        'text-xs',
                    )}
                    data-slot="sub-task-done-toggle"
                    type="button"
                    onClick={() => onDoneShownChange(!doneShown)}
                >
                    <ChevronRight
                        className={cn(
                            'size-3.5',
                            'transition-transform',

                            doneShown && 'rotate-90',
                        )}
                    />
                    {__np(
                        'sub-tasks',
                        '%d done',
                        '%d done',
                        done.length,
                        done.length,
                    )}
                </button>
            </td>
        </tr>
    );

    return (
        <>
            {open.map((t) => (
                <React.Fragment key={t.id}>
                    {renderRow(t, t.id === lastId)}
                </React.Fragment>
            ))}
            {doneRow}
            {doneShown &&
                done.map((t) => (
                    <React.Fragment key={t.id}>
                        {renderRow(t, t.id === lastId)}
                    </React.Fragment>
                ))}
            {hasHiddenRow && (
                <tr className={cn('bg-muted/20', 'border-b', 'h-9')}>
                    <td className={cn('relative')}>
                        <SubTaskRail className={railClassName} end={!onAdd} />
                    </td>
                    <td
                        className={cn('px-3', 'py-1')}
                        colSpan={columnCount - 1}
                    >
                        <button
                            className={cn(
                                'hover:text-foreground',
                                'hover:underline',
                                'px-1.5',
                                'py-1',
                                'text-muted-foreground',
                                'text-xs',
                            )}
                            data-slot="sub-task-hidden-toggle"
                            type="button"
                            onClick={hidden.onShow}
                        >
                            {__n(
                                '%d other subtask doesn’t match: show it',
                                '%d other subtasks don’t match: show them',
                                hidden.count,
                                hidden.count,
                            )}
                        </button>
                    </td>
                </tr>
            )}
            {onAdd && (
                <tr className={cn('bg-muted/20', 'border-b', 'h-9')}>
                    <td className={cn('relative')}>
                        <SubTaskRail className={railClassName} end />
                    </td>
                    <td
                        className={cn('px-3', 'py-1')}
                        colSpan={columnCount - 1}
                    >
                        <SubTaskQuickAdd onAdd={onAdd} />
                    </td>
                </tr>
            )}
        </>
    );
}

export {
    SubTaskFoldButton,
    SubTaskGroup,
    SubTaskProgress,
    SubTaskQuickAdd,
    SubTaskRail,
    type ISubTaskFoldButtonProps,
    type ISubTaskGroupProps,
    type ISubTaskProgressProps,
    type ISubTaskQuickAddProps,
    type ISubTaskRailProps,
};
