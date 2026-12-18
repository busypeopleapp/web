import * as React from 'react';

import { Icon } from '@busypeople/ui/components/icon';
import { Input } from '@busypeople/ui/components/input';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@busypeople/ui/components/popover';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { ChevronDownIcon, Image as ImageIcon, Search, X } from 'lucide-react';
import { iconNames } from 'lucide-react/dynamic';

interface ILucideIconPickerProps {
    /**
     * Additional CSS class names applied to the trigger.
     */
    className?: string;
    /**
     * Disables the trigger and prevents opening the picker.
     */
    disabled?: boolean;
    /**
     * Empty-state message shown when the search yields no results.
     */
    emptyText?: string;
    /**
     * Whether the picker is invalid (e.g. for form validation styling).
     */
    invalid?: boolean;
    /**
     * Callback fired when the selected icon changes. Called with `undefined`
     * when the user clears the selection.
     */
    onValueChange?: (value: string | undefined) => void;
    /**
     * Placeholder shown when no icon is selected.
     */
    placeholder?: string;
    /**
     * Must be filled: said to assistive technologies (`aria-required`).
     */
    required?: boolean;
    /**
     * Placeholder shown inside the search input.
     */
    searchPlaceholder?: string;
    /**
     * Currently selected Lucide icon name (kebab-case, e.g. `"folder"`).
     */
    value?: string;
}

const PAGE_SIZE = 100;

/**
 * Picker for selecting a Lucide icon by name.
 *
 * The trigger renders the currently selected icon's name (or `placeholder`
 * when none is selected). Clicking the trigger opens a popover with a search
 * input and a paginated grid of all Lucide icons; selecting an icon calls
 * `onValueChange` and closes the popover. A "clear" cell at the start of the
 * grid lets the user reset the value to `undefined`.
 */
function LucideIconPicker({
    className,
    disabled,
    emptyText,
    invalid,
    onValueChange,
    placeholder,
    required,
    searchPlaceholder,
    value,
}: ILucideIconPickerProps) {
    const { __ } = useI18N();
    const [open, setOpen] = React.useState(false);
    const [query, setQuery] = React.useState('');
    const [visibleCount, setVisibleCount] = React.useState(PAGE_SIZE);

    const filtered = React.useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) {
            return iconNames;
        }
        return iconNames.filter((name) => name.includes(q));
    }, [query]);

    React.useEffect(() => {
        setVisibleCount(PAGE_SIZE);
    }, [/* effect dep */ query]);

    const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
        const el = e.currentTarget;
        if (el.scrollHeight - el.scrollTop - el.clientHeight < 200) {
            setVisibleCount((c) => Math.min(c + PAGE_SIZE, filtered.length));
        }
    };

    const visibleIcons = filtered.slice(0, visibleCount);

    const select = (name: string | undefined) => {
        onValueChange?.(name);
        setOpen(false);
    };

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger
                aria-invalid={invalid || undefined}
                aria-required={required || undefined}
                className={cn(
                    'aria-invalid:border-destructive',
                    'aria-invalid:ring-destructive/20',
                    'bg-transparent',
                    'border',
                    'border-input',
                    'disabled:cursor-not-allowed',
                    'disabled:opacity-50',
                    'flex',
                    'focus-visible:border-ring',
                    'focus-visible:ring-[3px]',
                    'focus-visible:ring-ring/50',
                    'gap-2',
                    'h-9',
                    'items-center',
                    'outline-none',
                    'px-3',
                    'py-2',
                    'rounded-md',
                    'shadow-xs',
                    'text-sm',
                    'w-full',

                    className,
                )}
                data-slot="lucide-icon-picker-trigger"
                disabled={disabled}
                type="button"
            >
                <Icon
                    className={cn('shrink-0', 'size-4')}
                    default={ImageIcon}
                    lucide={value}
                />
                <span
                    className={cn(
                        'min-w-0',
                        'truncate',
                        !value && 'text-muted-foreground',
                    )}
                >
                    {value ?? placeholder ?? __('Pick an icon')}
                </span>
                <ChevronDownIcon
                    className={cn('ml-auto', 'opacity-50', 'size-4')}
                />
            </PopoverTrigger>
            <PopoverContent
                align="start"
                className={cn('p-0', 'w-80')}
                data-slot="lucide-icon-picker-content"
            >
                <div className={cn('flex', 'flex-col', 'gap-2', 'p-2')}>
                    <div className={cn('relative')}>
                        <Search
                            className={cn(
                                '-translate-y-1/2',
                                'absolute',
                                'left-2',
                                'opacity-50',
                                'pointer-events-none',
                                'size-4',
                                'top-1/2',
                            )}
                        />
                        <Input
                            aria-label={__('Search icons')}
                            className={cn('pl-8')}
                            placeholder={
                                searchPlaceholder ?? __('Search icons...')
                            }
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                        />
                    </div>
                    {filtered.length === 0 ? (
                        <p
                            className={cn(
                                'p-4',
                                'text-center',
                                'text-muted-foreground',
                                'text-sm',
                            )}
                            data-slot="lucide-icon-picker-empty"
                        >
                            {emptyText ?? __('No icons found.')}
                        </p>
                    ) : (
                        <div
                            className={cn('max-h-72', 'overflow-y-auto')}
                            data-slot="lucide-icon-picker-scroll"
                            onScroll={handleScroll}
                        >
                            <div
                                className={cn(
                                    'gap-1',
                                    'grid',
                                    'grid-cols-8',
                                    'p-1',
                                )}
                                data-slot="lucide-icon-picker-grid"
                            >
                                {value !== undefined && (
                                    <button
                                        aria-label={__('Clear icon')}
                                        className={cn(
                                            'aspect-square',
                                            'flex',
                                            'hover:bg-accent',
                                            'items-center',
                                            'justify-center',
                                            'rounded-sm',
                                            'text-muted-foreground',
                                        )}
                                        data-slot="lucide-icon-picker-clear"
                                        type="button"
                                        onClick={() => select(undefined)}
                                    >
                                        <X className={cn('size-4')} />
                                    </button>
                                )}
                                {visibleIcons.map((name) => (
                                    <button
                                        aria-label={name}
                                        className={cn(
                                            'aspect-square',
                                            'flex',
                                            'hover:bg-accent',
                                            'items-center',
                                            'justify-center',
                                            'rounded-sm',

                                            value === name &&
                                                'bg-accent text-accent-foreground',
                                        )}
                                        data-slot="lucide-icon-picker-item"
                                        key={name}
                                        title={name}
                                        type="button"
                                        onClick={() => select(name)}
                                    >
                                        <Icon
                                            className={cn('size-4')}
                                            default={ImageIcon}
                                            lucide={name}
                                        />
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </PopoverContent>
        </Popover>
    );
}

export { LucideIconPicker, type ILucideIconPickerProps };
