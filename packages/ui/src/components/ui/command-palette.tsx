import * as React from 'react';

import { excerptParts } from '@busypeople/lib/documents/search';
import { Kbd } from '@busypeople/ui/components/kbd';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Command } from 'cmdk';
import { ChevronRight, Search } from 'lucide-react';
import { Dialog as DialogPrimitive } from 'radix-ui';

/** One choice of the palette: a place, a thing found, an action. */
interface ICommandPaletteItem {
    /**
     * A line under it: a search excerpt, its matches between U+0002 and
     * U+0003 (highlighted, never read as HTML).
     */
    excerpt?: string;
    icon?: React.ComponentType<React.SVGProps<SVGSVGElement>>;
    /** Unique in the palette. */
    id: string;
    label: string;
    /** A discreet state beside it ("Completed"). */
    marker?: string;
    /** Beside it, quieter: where it is, a time, a kind. */
    meta?: string;
    /**
     * Opens its own level (→, or its chevron): a module's or a project's
     * items. Absent: it has none.
     */
    onInside?: () => void;
    /** Done on ↵ or a click (may open its level too). */
    onSelect: () => void;
}

/** Choices shown together, under a heading. */
interface ICommandPaletteGroup {
    heading: string;
    id: string;
    items: ICommandPaletteItem[];
}

interface ICommandPaletteProps {
    /** What the actions apply to ("On #128 Fix the login"), if any. */
    context?: null | string;
    groups: ICommandPaletteGroup[];
    /** Results still coming (a search). */
    loading?: boolean;
    /** Goes up a level (← or Backspace in an empty field). */
    onBack: () => void;
    onOpenChange: (open: boolean) => void;
    onQueryChange: (query: string) => void;
    open: boolean;
    query: string;
    /** The levels entered, outermost first ("Projects", "Website"). */
    scope: string[];
}

/** A search excerpt on one line, its matches marked (text, never HTML). */
function Excerpt({ text }: { text: string }) {
    return (
        <span
            className={cn('text-muted-foreground', 'text-xs', 'truncate')}
            data-slot="command-palette-excerpt"
        >
            {excerptParts(text).map((part, index) =>
                part.match ? (
                    <mark
                        className={cn(
                            'bg-amber-200/70',
                            'dark:bg-amber-400/30',
                            'dark:text-foreground',
                            'rounded-sm',
                            'text-foreground',
                        )}
                        key={index}
                    >
                        {part.text}
                    </mark>
                ) : (
                    <React.Fragment key={index}>{part.text}</React.Fragment>
                ),
            )}
        </span>
    );
}

/**
 * The command palette (⌘K): one field to go anywhere, find anything and
 * act. Arrows move, ↵ opens, → looks inside a place (a module, a project),
 * ← or Backspace in an empty field goes back up, Escape closes. What it
 * lists is its caller's: it filters nothing itself. Full screen on a
 * phone.
 */
function CommandPalette({
    context,
    groups,
    loading = false,
    onBack,
    onOpenChange,
    onQueryChange,
    open,
    query,
    scope,
}: ICommandPaletteProps) {
    const { __ } = useI18N();
    // The choice under the cursor, for →.
    const [highlighted, setHighlighted] = React.useState('');
    const items = new Map(
        groups.flatMap((g) => g.items.map((i) => [i.id, i] as const)),
    );
    const hasItems = items.size > 0;

    // Another query, or results come in: the first choice is under the
    // cursor again, unless the user moved it there with the arrows (and
    // their choice is still listed).
    const ids = [...items.keys()].join('\n');
    const [moved, setMoved] = React.useState(false);
    const [seen, setSeen] = React.useState({ ids, query });
    if (seen.ids !== ids || seen.query !== query) {
        const newQuery = seen.query !== query;
        setSeen({ ids, query });
        if (newQuery) setMoved(false);
        if (newQuery || !moved || !items.has(highlighted)) {
            setHighlighted(items.keys().next().value ?? '');
        }
    }

    const onKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') setMoved(true);
        const field = e.target as HTMLInputElement;
        const atEnd =
            field.selectionStart === field.value.length &&
            field.selectionEnd === field.value.length;
        if (e.key === 'ArrowRight' && atEnd) {
            const item = items.get(highlighted);
            if (item?.onInside) {
                e.preventDefault();
                item.onInside();
            }
        } else if (
            (e.key === 'ArrowLeft' || e.key === 'Backspace') &&
            query === '' &&
            scope.length > 0
        ) {
            e.preventDefault();
            onBack();
        }
    };

    return (
        <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
            <DialogPrimitive.Portal>
                <DialogPrimitive.Overlay
                    className={cn('bg-black/40', 'fixed', 'inset-0', 'z-50')}
                />
                <DialogPrimitive.Content
                    aria-describedby={undefined}
                    className={cn(
                        'bg-background',
                        'fixed',
                        'flex',
                        'flex-col',
                        'inset-0',
                        'lg:-translate-x-1/2',
                        'lg:border',
                        'lg:inset-auto',
                        'lg:left-1/2',
                        'lg:max-h-[min(36rem,calc(100vh-8rem))]',
                        'lg:rounded-xl',
                        'lg:top-[12vh]',
                        'lg:w-[min(40rem,calc(100vw-2rem))]',
                        'overflow-hidden',
                        'shadow-2xl',
                        'z-50',
                    )}
                    data-slot="command-palette"
                >
                    <DialogPrimitive.Title className={cn('sr-only')}>
                        {__('Search or go to')}
                    </DialogPrimitive.Title>
                    <Command
                        className={cn('flex', 'flex-col', 'min-h-0')}
                        label={__('Search or go to')}
                        loop
                        shouldFilter={false}
                        value={highlighted}
                        onKeyDown={onKeyDown}
                        onValueChange={setHighlighted}
                    >
                        <div
                            className={cn(
                                'border-b',
                                'flex',
                                'gap-2',
                                'items-center',
                                'px-4',
                                'py-3',
                            )}
                        >
                            <Search
                                aria-hidden
                                className={cn(
                                    'shrink-0',
                                    'size-4',
                                    'text-muted-foreground',
                                )}
                            />
                            {scope.map((level) => (
                                <span
                                    className={cn(
                                        'bg-muted',
                                        'font-medium',
                                        'max-w-40',
                                        'px-2',
                                        'py-0.5',
                                        'rounded-md',
                                        'shrink-0',
                                        'text-sm',
                                        'truncate',
                                    )}
                                    data-slot="command-palette-scope"
                                    key={level}
                                >
                                    {__('%s ›', level)}
                                </span>
                            ))}
                            <Command.Input
                                autoFocus
                                className={cn(
                                    'bg-transparent',
                                    'flex-1',
                                    'min-w-0',
                                    'outline-none',
                                    'placeholder:text-muted-foreground',
                                    'text-base',
                                )}
                                placeholder={
                                    scope.length > 0
                                        ? __('Filter…')
                                        : __(
                                              'Search, or type > for actions, # for a task, @ for people',
                                          )
                                }
                                value={query}
                                onValueChange={onQueryChange}
                            />
                            <DialogPrimitive.Close
                                className={cn(
                                    'cursor-pointer',
                                    'hidden',
                                    'lg:inline-block',
                                )}
                            >
                                <Kbd>{__('esc')}</Kbd>
                            </DialogPrimitive.Close>
                            <DialogPrimitive.Close
                                className={cn(
                                    'cursor-pointer',
                                    'lg:hidden',
                                    'text-primary',
                                    'text-sm',
                                )}
                            >
                                {__('Cancel')}
                            </DialogPrimitive.Close>
                        </div>
                        {context && (
                            <p
                                className={cn(
                                    'bg-primary/5',
                                    'border-b',
                                    'px-4',
                                    'py-2',
                                    'text-primary',
                                    'text-xs',
                                )}
                                data-slot="command-palette-context"
                            >
                                {context}
                            </p>
                        )}
                        <Command.List
                            className={cn(
                                'flex-1',
                                'min-h-0',
                                'overflow-y-auto',
                                'p-2',
                            )}
                        >
                            {loading && !hasItems && (
                                <Command.Loading>
                                    <p
                                        className={cn(
                                            'px-2',
                                            'py-6',
                                            'text-center',
                                            'text-muted-foreground',
                                            'text-sm',
                                        )}
                                    >
                                        {__('Searching…')}
                                    </p>
                                </Command.Loading>
                            )}
                            {!loading && (
                                <Command.Empty
                                    className={cn(
                                        'px-2',
                                        'py-6',
                                        'text-center',
                                        'text-muted-foreground',
                                        'text-sm',
                                    )}
                                >
                                    {__('Nothing found.')}
                                </Command.Empty>
                            )}
                            {groups.map((group) =>
                                group.items.length === 0 ? null : (
                                    <Command.Group
                                        className={cn(
                                            '**:[[cmdk-group-heading]]:font-semibold',
                                            '**:[[cmdk-group-heading]]:pb-1',
                                            '**:[[cmdk-group-heading]]:pt-2',
                                            '**:[[cmdk-group-heading]]:px-2',
                                            '**:[[cmdk-group-heading]]:text-muted-foreground',
                                            '**:[[cmdk-group-heading]]:text-xs',
                                        )}
                                        heading={group.heading}
                                        key={group.id}
                                    >
                                        {group.items.map((item) => (
                                            <Command.Item
                                                className={cn(
                                                    'cursor-pointer',
                                                    'data-[selected=true]:bg-accent',
                                                    'data-[selected=true]:text-accent-foreground',
                                                    'flex',
                                                    'gap-2.5',
                                                    'items-center',
                                                    'px-2',
                                                    'py-2',
                                                    'rounded-md',
                                                    'text-sm',
                                                )}
                                                key={item.id}
                                                value={item.id}
                                                onSelect={item.onSelect}
                                            >
                                                {item.icon && (
                                                    <item.icon
                                                        aria-hidden
                                                        className={cn(
                                                            'shrink-0',
                                                            'size-4',
                                                            'text-muted-foreground',
                                                        )}
                                                    />
                                                )}
                                                <span
                                                    className={cn(
                                                        'flex',
                                                        'flex-1',
                                                        'flex-col',
                                                        'min-w-0',
                                                    )}
                                                >
                                                    <span
                                                        className={cn(
                                                            'truncate',
                                                        )}
                                                    >
                                                        {item.label}
                                                    </span>
                                                    {item.excerpt && (
                                                        <Excerpt
                                                            text={item.excerpt}
                                                        />
                                                    )}
                                                </span>
                                                {item.marker && (
                                                    <span
                                                        className={cn(
                                                            'border',
                                                            'px-1.5',
                                                            'rounded',
                                                            'shrink-0',
                                                            'text-[10px]',
                                                            'text-muted-foreground',
                                                        )}
                                                        data-slot="command-palette-marker"
                                                    >
                                                        {item.marker}
                                                    </span>
                                                )}
                                                {item.meta && (
                                                    <span
                                                        className={cn(
                                                            'max-w-[40%]',
                                                            'shrink-0',
                                                            'text-muted-foreground',
                                                            'text-xs',
                                                            'truncate',
                                                        )}
                                                    >
                                                        {item.meta}
                                                    </span>
                                                )}
                                                {item.onInside && (
                                                    // A phone has no →.
                                                    <button
                                                        aria-label={__(
                                                            'Look inside',
                                                        )}
                                                        className={cn(
                                                            'cursor-pointer',
                                                            'hover:bg-background',
                                                            'rounded',
                                                            'shrink-0',
                                                            'text-muted-foreground',
                                                        )}
                                                        tabIndex={-1}
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            item.onInside?.();
                                                        }}
                                                    >
                                                        <ChevronRight
                                                            aria-hidden
                                                            className={cn(
                                                                'size-4',
                                                            )}
                                                        />
                                                    </button>
                                                )}
                                            </Command.Item>
                                        ))}
                                    </Command.Group>
                                ),
                            )}
                        </Command.List>
                        <div
                            aria-hidden
                            className={cn(
                                'bg-muted/40',
                                'border-t',
                                'flex-wrap',
                                'gap-x-3.5',
                                'gap-y-1',
                                'hidden',
                                'lg:flex',
                                'px-4',
                                'py-2',
                                'text-muted-foreground',
                                'text-xs',
                            )}
                        >
                            <span>
                                <Kbd>{'↑↓'}</Kbd> {__('move')}
                            </span>
                            <span>
                                <Kbd>{'↵'}</Kbd> {__('open')}
                            </span>
                            <span>
                                <Kbd>{'→'}</Kbd> {__('inside')}
                            </span>
                            <span>
                                <Kbd>{'←'}</Kbd> {__('back')}
                            </span>
                            <span>
                                <Kbd>{'>'}</Kbd> {__('actions')}
                            </span>
                            <span>
                                <Kbd>{'#'}</Kbd> {__('task')}
                            </span>
                            <span>
                                <Kbd>{'@'}</Kbd> {__('people')}
                            </span>
                        </div>
                    </Command>
                </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
    );
}

export {
    CommandPalette,
    type ICommandPaletteGroup,
    type ICommandPaletteItem,
    type ICommandPaletteProps,
};
