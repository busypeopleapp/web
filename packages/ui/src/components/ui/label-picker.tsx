import * as React from 'react';

import type {
    IItemLabel,
    ILabelCategoryValues,
    ILabelValue,
} from '@busypeople/lib/labels/types';
import { matchWords } from '@busypeople/lib/strings/match';
import { Button } from '@busypeople/ui/components/button';
import { Input } from '@busypeople/ui/components/input';
import { LabelChip } from '@busypeople/ui/components/label-chip';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@busypeople/ui/components/popover';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { Check, Settings, Tags } from 'lucide-react';

/** The most labels an item holds (the server's limit). */
const ITEM_LABELS_MAX = 50;

/** Whether a value matches what's typed: `category::value`, or words. */
function matches(
    category: ILabelCategoryValues,
    value: ILabelValue,
    query: string,
): boolean {
    const q = query.trim();
    if (!q) return true;
    const [left, right] = q.split('::');
    if (right !== undefined) {
        return (
            (!left || !!matchWords(category.name, left)) &&
            (!right || !!matchWords(value.name, right))
        );
    }
    return (
        !!matchWords(`${category.name} ${value.name}`, q) ||
        !!(value.short && matchWords(value.short, q)) ||
        !!(category.short && matchWords(category.short, q))
    );
}

interface ILabelPickerProps {
    /** The scope's categories with their values, by priority. */
    categories: ILabelCategoryValues[];
    /** The item's labels, as the API gives them. */
    labels: IItemLabel[];
    /** Its labels changed: all its value ids, to save at once. */
    onChange: (valueIds: string[]) => void;
    /** Opens the label settings (admins only); unset: no link. */
    onManage?: () => void;
}

/**
 * A "Labels" button opening a search over every `category::value`, grouped
 * by category: picking a value of a single-value category swaps the old
 * one out (its check moves); one of a multiple category toggles. Members
 * choose among existing values; admins get "Manage labels" at the bottom.
 * Nothing in a read-only workspace.
 */
function LabelPicker({
    categories,
    labels,
    onChange,
    onManage,
}: ILabelPickerProps) {
    const { __, __p } = useI18N();
    const [open, setOpen] = React.useState(false);
    const [query, setQuery] = React.useState('');
    const [active, setActive] = React.useState(0);
    const listId = React.useId();
    // A read-only workspace: no labels to pick.
    const { readOnly } = useWorkspaceState();
    const ids = new Set(labels.map((l) => l.id));
    const full = ids.size >= ITEM_LABELS_MAX;

    const groups = categories
        .map((category) => ({
            category,
            values: category.values.filter((v) => matches(category, v, query)),
        }))
        .filter((g) => g.values.length > 0);
    const flat = groups.flatMap((g) =>
        g.values.map((value) => ({ category: g.category, value })),
    );
    const current = Math.min(active, flat.length - 1);
    // Each value's place in the whole list, for the arrow keys.
    const order = new Map(flat.map((item, i) => [item.value.id, i]));
    // At the limit, only a value that replaces one (or is removed) goes.
    const blocked = (category: ILabelCategoryValues, value: ILabelValue) =>
        full &&
        !ids.has(value.id) &&
        (category.multiple ||
            !labels.some((l) => l.category.id === category.id));

    const pick = (category: ILabelCategoryValues, value: ILabelValue) => {
        if (blocked(category, value)) return;
        if (ids.has(value.id)) {
            onChange([...ids].filter((id) => id !== value.id));
            return;
        }
        // A single-value category: the old value goes.
        const kept = category.multiple
            ? [...ids]
            : labels
                  .filter((l) => l.category.id !== category.id)
                  .map((l) => l.id);
        onChange([...kept, value.id]);
    };

    if (readOnly) return null;

    return (
        <Popover
            open={open}
            onOpenChange={(next) => {
                setOpen(next);
                setQuery('');
                setActive(0);
            }}
        >
            <PopoverTrigger asChild>
                <Button size="sm" type="button" variant="outline">
                    <Tags aria-hidden />
                    {__p('labels', 'Labels')}
                </Button>
            </PopoverTrigger>
            <PopoverContent
                align="start"
                className={cn('flex', 'flex-col', 'gap-2', 'p-2', 'w-80')}
            >
                <Input
                    aria-activedescendant={
                        flat[current]
                            ? `${listId}-${flat[current].value.id}`
                            : undefined
                    }
                    aria-controls={listId}
                    aria-expanded
                    aria-label={__('Search labels')}
                    autoFocus
                    className={cn('font-mono', 'h-8')}
                    placeholder="category::value"
                    role="combobox"
                    value={query}
                    onChange={(e) => {
                        setQuery(e.target.value);
                        setActive(0);
                    }}
                    onKeyDown={(e) => {
                        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                            e.preventDefault();
                            if (!flat.length) return;
                            const step = e.key === 'ArrowDown' ? 1 : -1;
                            setActive(
                                (current + step + flat.length) % flat.length,
                            );
                        } else if (e.key === 'Enter') {
                            e.preventDefault();
                            const item = flat[current];
                            if (item) pick(item.category, item.value);
                        }
                    }}
                />
                <div
                    aria-label={__p('labels', 'Labels')}
                    aria-multiselectable
                    className={cn('max-h-72', 'overflow-y-auto')}
                    id={listId}
                    role="listbox"
                >
                    {groups.map(({ category, values }) => (
                        <div
                            aria-labelledby={`${listId}-g-${category.id}`}
                            key={category.id}
                            role="group"
                        >
                            <div
                                className={cn(
                                    'font-medium',
                                    'pt-2',
                                    'px-2',
                                    'text-muted-foreground',
                                    'text-xs',
                                )}
                                id={`${listId}-g-${category.id}`}
                            >
                                {category.name}
                                {!category.multiple && (
                                    <span className={cn('font-normal')}>
                                        {' · '}
                                        {__('one value')}
                                    </span>
                                )}
                            </div>
                            {values.map((value) => {
                                const i = order.get(value.id) ?? -1;
                                const off = blocked(category, value);
                                return (
                                    <div
                                        aria-disabled={off || undefined}
                                        aria-selected={ids.has(value.id)}
                                        className={cn(
                                            'cursor-pointer',
                                            'flex',
                                            'gap-2',
                                            'items-center',
                                            'px-2',
                                            'py-1',
                                            'rounded-sm',

                                            i === current && 'bg-accent',
                                            off && 'cursor-not-allowed',
                                            off && 'opacity-50',
                                        )}
                                        id={`${listId}-${value.id}`}
                                        key={value.id}
                                        role="option"
                                        onClick={() => pick(category, value)}
                                        onPointerMove={() => setActive(i)}
                                    >
                                        <Check
                                            aria-hidden
                                            className={cn(
                                                'shrink-0',
                                                'size-4',
                                                !ids.has(value.id) &&
                                                    'invisible',
                                            )}
                                        />
                                        <LabelChip
                                            label={{ category, value }}
                                        />
                                    </div>
                                );
                            })}
                        </div>
                    ))}
                </div>
                {flat.length === 0 && (
                    <p
                        className={cn(
                            'px-2',
                            'text-muted-foreground',
                            'text-sm',
                        )}
                        role="status"
                    >
                        {__('No label matches.')}
                    </p>
                )}
                {full && (
                    <p
                        className={cn(
                            'px-2',
                            'text-muted-foreground',
                            'text-xs',
                        )}
                    >
                        {__('An item holds at most 50 labels.')}
                    </p>
                )}
                {onManage && (
                    <Button
                        className={cn('justify-start')}
                        size="sm"
                        type="button"
                        variant="ghost"
                        onClick={() => {
                            setOpen(false);
                            onManage();
                        }}
                    >
                        <Settings aria-hidden />
                        {__('Manage labels')}
                    </Button>
                )}
            </PopoverContent>
        </Popover>
    );
}

export { LabelPicker };
