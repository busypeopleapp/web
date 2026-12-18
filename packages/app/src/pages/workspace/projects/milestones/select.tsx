import { useId, useMemo, useState } from 'react';

import type { Milestone } from '@busypeople/app/pages/workspace/projects/milestones/context';
import { milestoneNameSchema } from '@busypeople/app/pages/workspace/projects/milestones/create-schema';
import { searchMilestones } from '@busypeople/app/pages/workspace/projects/milestones/search';
import { describeError } from '@busypeople/lib/error/describe';
import { isConflictError } from '@busypeople/lib/error/service.error';
import { Button } from '@busypeople/ui/components/button';
import { Checkbox } from '@busypeople/ui/components/checkbox';
import { Input } from '@busypeople/ui/components/input';
import { Label } from '@busypeople/ui/components/label';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@busypeople/ui/components/popover';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Check, ChevronsUpDown, Plus, Search } from 'lucide-react';

/** Option id of "no milestone" in the picker. */
const NONE = '__none__';
/** Option id of "create a milestone" in the picker. */
const CREATE = '__create__';

interface IMilestoneSelectProps {
    className?: string;
    disabled?: boolean;
    milestones: Milestone[];
    /** Label of the option picking no milestone. */
    noneLabel?: string;
    onChange: (milestone: string | null) => void;
    /**
     * Creates a milestone with this name and resolves with its id. When
     * set, the picker offers "Create a milestone" and picks the new one.
     */
    onCreate?: (name: string) => Promise<string>;
    /** Text of the button while `value` is undefined (an action picker). */
    placeholder?: string;
    /** Milestone id, null for none, undefined for an action picker. */
    value: string | null | undefined;
}

/**
 * Picks a milestone, or none, in a popover with a search box: type to
 * narrow the list, arrows and Enter to pick. Open milestones come first;
 * completed ones follow, marked as completed, so a task can still be moved
 * to one. With `onCreate`, a last item creates a milestone: named after
 * the search text, or after a name typed next.
 */
export const MilestoneSelect = ({
    className,
    disabled,
    milestones,
    noneLabel,
    onChange,
    onCreate,
    placeholder,
    value,
}: IMilestoneSelectProps) => {
    const { __ } = useI18N();
    const { getLogger } = useLogger();
    const listId = useId();
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [active, setActive] = useState(0);
    // Asking for the name of a new milestone, instead of searching.
    const [naming, setNaming] = useState(false);
    const [creating, setCreating] = useState(false);
    const [createError, setCreateError] = useState<string | null>(null);

    const none = noneLabel ?? __('No milestone');
    const label = (m: Milestone) =>
        m.completed_at ? __('%s (completed)', m.name) : m.name;

    const name = query.trim();
    const createLabel = name
        ? __('Create milestone "%s"', name)
        : __('Create a milestone');
    const options = useMemo(() => {
        const create = onCreate ? [{ id: CREATE, label: createLabel }] : [];
        if (naming) return create;
        const found = searchMilestones(milestones, query, {
            showCompleted: true,
        });
        // No "create" item for a name that is already taken.
        const taken = found.some(
            (m) => m.name.toLowerCase() === name.toLowerCase(),
        );
        return [
            ...(name ? [] : [{ id: NONE, label: none }]),
            ...found.map((m) => ({ id: m.id, label: label(m) })),
            ...(taken ? [] : create),
        ];
        // `label` only depends on the language.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [milestones, query, none, naming, onCreate, createLabel]);

    const selected = value ? milestones.find((m) => m.id === value) : null;
    const text =
        value === undefined
            ? (placeholder ?? '')
            : selected
              ? label(selected)
              : value
                ? '…'
                : none;

    const create = async () => {
        if (!onCreate || creating) return;
        if (!name) {
            // Ask for the name first.
            setNaming(true);
            setActive(0);
            return;
        }
        const checked = milestoneNameSchema.safeParse(name);
        if (!checked.success) {
            setCreateError(checked.error.issues[0].message);
            return;
        }
        setCreating(true);
        setCreateError(null);
        try {
            const id = await onCreate(name);
            getLogger(
                '@busypeople/app/pages/workspace/projects/milestones/select:create',
            ).debug('milestone created from the picker', { milestoneId: id });
            onChange(id);
            setOpen(false);
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/workspace/projects/milestones/select:create',
            ).debug('failed to create milestone from the picker', {
                conflict: isConflictError(err),
                error: describeError(err),
            });
            setCreateError(
                isConflictError(err)
                    ? __('A milestone with this name already exists.')
                    : __('Failed to create milestone.'),
            );
        } finally {
            setCreating(false);
        }
    };

    const pick = (id: string) => {
        if (id === CREATE) {
            void create();
            return;
        }
        getLogger(
            '@busypeople/app/pages/workspace/projects/milestones/select:pick',
        ).debug('milestone picked', {
            milestoneId: id === NONE ? null : id,
        });
        onChange(id === NONE ? null : id);
        setOpen(false);
    };

    return (
        <Popover
            open={open}
            onOpenChange={(o) => {
                setOpen(o);
                setQuery('');
                setActive(0);
                setNaming(false);
                setCreateError(null);
            }}
        >
            <PopoverTrigger asChild>
                <Button
                    aria-expanded={open}
                    className={cn(
                        'font-normal',
                        'justify-between',
                        'w-full',

                        value === undefined && 'text-muted-foreground',
                        className,
                    )}
                    disabled={disabled}
                    role="combobox"
                    variant="outline"
                >
                    <span className={cn('truncate')}>{text}</span>
                    <ChevronsUpDown className={cn('opacity-50', 'size-4')} />
                </Button>
            </PopoverTrigger>
            <PopoverContent
                align="start"
                className={cn(
                    'min-w-64',
                    'p-0',
                    'w-(--radix-popover-trigger-width)',
                )}
                onEscapeKeyDown={(e) => {
                    // While naming a new milestone, Escape goes back to the
                    // search instead of closing.
                    if (naming) {
                        e.preventDefault();
                        setNaming(false);
                        setQuery('');
                        setCreateError(null);
                    }
                }}
            >
                <div
                    className={cn(
                        'border-b',
                        'flex',
                        'gap-2',
                        'items-center',
                        'px-3',
                    )}
                >
                    {naming ? (
                        <Plus
                            className={cn('opacity-50', 'shrink-0', 'size-4')}
                        />
                    ) : (
                        <Search
                            className={cn('opacity-50', 'shrink-0', 'size-4')}
                        />
                    )}
                    <Input
                        aria-activedescendant={
                            options[active]
                                ? `${listId}-${options[active].id}`
                                : undefined
                        }
                        aria-controls={listId}
                        autoFocus
                        className={cn(
                            'border-0',
                            'focus-visible:ring-0',
                            'px-0',
                            'shadow-none',
                        )}
                        disabled={creating}
                        // Remounted when asking for a name, to focus it.
                        key={naming ? 'name' : 'search'}
                        placeholder={
                            naming
                                ? __('Name of the new milestone')
                                : __('Search milestones…')
                        }
                        value={query}
                        onChange={(e) => {
                            setQuery(e.target.value);
                            setActive(0);
                            setCreateError(null);
                        }}
                        onKeyDown={(e) => {
                            if (e.key === 'ArrowDown') {
                                e.preventDefault();
                                setActive((a) =>
                                    Math.min(a + 1, options.length - 1),
                                );
                            } else if (e.key === 'ArrowUp') {
                                e.preventDefault();
                                setActive((a) => Math.max(a - 1, 0));
                            } else if (e.key === 'Enter' && options[active]) {
                                e.preventDefault();
                                pick(options[active].id);
                            }
                        }}
                    />
                </div>
                {createError && (
                    <p
                        className={cn(
                            'pt-2',
                            'px-3',
                            'text-destructive',
                            'text-sm',
                        )}
                        role="alert"
                    >
                        {createError}
                    </p>
                )}
                <ul
                    className={cn('max-h-64', 'overflow-y-auto', 'p-1')}
                    id={listId}
                    role="listbox"
                >
                    {options.length === 0 && (
                        <li
                            className={cn(
                                'px-2',
                                'py-1.5',
                                'text-muted-foreground',
                                'text-sm',
                            )}
                        >
                            {__('No matching milestone.')}
                        </li>
                    )}
                    {options.map((o, i) => {
                        const isCreate = o.id === CREATE;
                        const isSelected =
                            value !== undefined && o.id === (value ?? NONE);
                        return (
                            <li
                                aria-selected={isSelected}
                                className={cn(
                                    'cursor-pointer',
                                    'flex',
                                    'gap-2',
                                    'items-center',
                                    'px-2',
                                    'py-1.5',
                                    'rounded-sm',
                                    'text-sm',

                                    i === active && [
                                        'bg-accent',
                                        'text-accent-foreground',
                                    ],
                                    isCreate && [
                                        'border-t',
                                        'mt-1',
                                        'text-primary',
                                    ],
                                    isCreate && creating && 'opacity-50',
                                )}
                                id={`${listId}-${o.id}`}
                                key={o.id}
                                role="option"
                                onClick={() => pick(o.id)}
                                onMouseMove={() => setActive(i)}
                            >
                                {isCreate ? (
                                    <Plus
                                        className={cn('shrink-0', 'size-4')}
                                    />
                                ) : (
                                    <Check
                                        className={cn(
                                            'shrink-0',
                                            'size-4',

                                            !isSelected && 'invisible',
                                        )}
                                    />
                                )}
                                <span className={cn('truncate')}>
                                    {o.label}
                                </span>
                            </li>
                        );
                    })}
                </ul>
            </PopoverContent>
        </Popover>
    );
};

interface IMilestoneChecklistProps {
    disabled?: boolean;
    /** Prefix of the input ids, unique on the page. */
    idPrefix: string;
    milestones: Milestone[];
    onChange: (next: string[]) => void;
    /** Checked milestone ids. */
    value: string[];
}

/**
 * Checkboxes picking milestones, with a search box and a scrolling list:
 * checked milestones first, then open ones; completed ones only with
 * "Show completed milestones".
 */
export const MilestoneChecklist = ({
    disabled,
    idPrefix,
    milestones,
    onChange,
    value,
}: IMilestoneChecklistProps) => {
    const { __ } = useI18N();
    const [query, setQuery] = useState('');
    const [showCompleted, setShowCompleted] = useState(false);
    // Checked when the list was last searched: kept on top while the user
    // checks and unchecks, so rows don't jump under the pointer.
    const [pinned, setPinned] = useState(value);
    const listed = searchMilestones(milestones, query, {
        keep: pinned,
        showCompleted,
    });
    const hasCompleted = milestones.some((m) => m.completed_at);

    const toggle = (id: string, checked: boolean) =>
        onChange(
            checked
                ? value.includes(id)
                    ? value
                    : [...value, id]
                : value.filter((x) => x !== id),
        );

    return (
        <div className={cn('flex', 'flex-col', 'gap-2')}>
            <div className={cn('relative')}>
                <Search
                    className={cn(
                        '-translate-y-1/2',
                        'absolute',
                        'left-2.5',
                        'opacity-50',
                        'size-4',
                        'top-1/2',
                    )}
                />
                <Input
                    aria-label={__('Search milestones…')}
                    className={cn('h-8', 'pl-8')}
                    disabled={disabled}
                    placeholder={__('Search milestones…')}
                    value={query}
                    onChange={(e) => {
                        setQuery(e.target.value);
                        setPinned(value);
                    }}
                />
            </div>
            <ul
                className={cn(
                    'flex',
                    'flex-col',
                    'gap-1.5',
                    'max-h-56',
                    'overflow-y-auto',
                )}
            >
                {listed.length === 0 && (
                    <li className={cn('text-muted-foreground', 'text-sm')}>
                        {milestones.length === 0
                            ? __('No milestone yet.')
                            : __('No matching milestone.')}
                    </li>
                )}
                {listed.map((m) => (
                    <li
                        className={cn('flex', 'gap-2', 'items-center')}
                        key={m.id}
                    >
                        <Checkbox
                            checked={value.includes(m.id)}
                            disabled={disabled}
                            id={`${idPrefix}-${m.id}`}
                            onCheckedChange={(c) => toggle(m.id, c === true)}
                        />
                        <Label
                            className={cn(
                                'font-normal',
                                'truncate',

                                !!m.completed_at && 'text-muted-foreground',
                            )}
                            htmlFor={`${idPrefix}-${m.id}`}
                            title={m.name}
                        >
                            {m.completed_at
                                ? __('%s (completed)', m.name)
                                : m.name}
                        </Label>
                    </li>
                ))}
            </ul>
            {hasCompleted && (
                <div className={cn('flex', 'gap-2', 'items-center')}>
                    <Checkbox
                        checked={showCompleted}
                        disabled={disabled}
                        id={`${idPrefix}-show-completed`}
                        onCheckedChange={(c) => {
                            setShowCompleted(c === true);
                            setPinned(value);
                        }}
                    />
                    <Label
                        className={cn('text-muted-foreground', 'text-xs')}
                        htmlFor={`${idPrefix}-show-completed`}
                    >
                        {__('Show completed milestones')}
                    </Label>
                </div>
            )}
        </div>
    );
};
