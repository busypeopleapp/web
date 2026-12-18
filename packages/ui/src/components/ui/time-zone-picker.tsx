import * as React from 'react';

import { searchTimeZones, timeZoneOptions } from '@busypeople/lib/time/zones';
import { Input } from '@busypeople/ui/components/input';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@busypeople/ui/components/popover';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Check, ChevronDownIcon, Globe, Search } from 'lucide-react';

interface ITimeZonePickerProps {
    className?: string;
    /** The label of the "no zone" choice, offered first when set. */
    clearLabel?: string;
    disabled?: boolean;
    invalid?: boolean;
    /** Called with the zone picked, or null for the "no zone" choice. */
    onValueChange: (value: null | string) => void;
    /** The IANA zone picked; null: none (`clearLabel`). */
    value: null | string;
}

/**
 * Picks a time zone by typing part of its name (`paris`, `new york`,
 * `utc+05`), case and accents aside. The arrow keys move through the
 * matches, Enter picks one.
 */
export function TimeZonePicker({
    className,
    clearLabel,
    disabled,
    invalid,
    onValueChange,
    value,
}: ITimeZonePickerProps) {
    const { __ } = useI18N();
    const [open, setOpen] = React.useState(false);
    const [query, setQuery] = React.useState('');
    const [active, setActive] = React.useState(0);
    const list = React.useRef<HTMLUListElement>(null);

    const options = React.useMemo(() => timeZoneOptions(), []);
    const matches = React.useMemo(
        () => searchTimeZones(options, query),
        [options, query],
    );
    // The "no zone" choice, while nothing is typed.
    const items: Array<{ label: string; zone: null | string }> = [
        ...(clearLabel && !query.trim()
            ? [{ label: clearLabel, zone: null }]
            : []),
        ...matches,
    ];
    const selected = options.find((o) => o.zone === value);

    React.useEffect(() => {
        setActive(0);
    }, [/* effect dep */ query]);

    // The active match stays in view.
    React.useEffect(() => {
        list.current
            ?.querySelector('[data-active="true"]')
            ?.scrollIntoView({ block: 'nearest' });
    }, [/* effect dep */ active]);

    const pick = (zone: null | string) => {
        onValueChange(zone);
        setOpen(false);
        setQuery('');
    };

    const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((i) => Math.min(i + 1, items.length - 1));
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((i) => Math.max(i - 1, 0));
        } else if (e.key === 'Enter') {
            e.preventDefault();
            const item = items[active];
            if (item) pick(item.zone);
        }
    };

    return (
        <Popover
            open={open}
            onOpenChange={(next) => {
                setOpen(next);
                if (!next) setQuery('');
            }}
        >
            <PopoverTrigger
                aria-invalid={invalid || undefined}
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
                data-slot="time-zone-picker-trigger"
                disabled={disabled}
                type="button"
            >
                <Globe className={cn('opacity-50', 'shrink-0', 'size-4')} />
                <span className={cn('min-w-0', 'truncate')}>
                    {selected?.label ?? clearLabel ?? value ?? ''}
                </span>
                <ChevronDownIcon
                    className={cn(
                        'ml-auto',
                        'opacity-50',
                        'shrink-0',
                        'size-4',
                    )}
                />
            </PopoverTrigger>
            <PopoverContent
                align="start"
                className={cn('p-0', 'w-(--radix-popover-trigger-width)')}
                data-slot="time-zone-picker-content"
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
                            aria-activedescendant={
                                items[active]
                                    ? `time-zone-${active}`
                                    : undefined
                            }
                            aria-controls="time-zone-list"
                            aria-label={__('Search time zones')}
                            className={cn('pl-8')}
                            placeholder={__('Paris, New York, UTC+05…')}
                            role="combobox"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            onKeyDown={onKeyDown}
                        />
                    </div>
                    {items.length === 0 ? (
                        <p
                            className={cn(
                                'p-4',
                                'text-center',
                                'text-muted-foreground',
                                'text-sm',
                            )}
                            data-slot="time-zone-picker-empty"
                        >
                            {__('No time zone found.')}
                        </p>
                    ) : (
                        <ul
                            className={cn('max-h-72', 'overflow-y-auto')}
                            id="time-zone-list"
                            ref={list}
                            role="listbox"
                        >
                            {items.map((item, index) => (
                                <li
                                    aria-selected={item.zone === value}
                                    className={cn(
                                        'cursor-default',
                                        'flex',
                                        'gap-2',
                                        'items-center',
                                        'px-2',
                                        'py-1.5',
                                        'rounded-sm',
                                        'text-sm',

                                        index === active &&
                                            'bg-accent text-accent-foreground',
                                    )}
                                    data-active={index === active}
                                    data-slot="time-zone-picker-item"
                                    id={`time-zone-${index}`}
                                    key={item.zone ?? ''}
                                    role="option"
                                    onClick={() => pick(item.zone)}
                                    onMouseMove={() => setActive(index)}
                                >
                                    <span className={cn('flex-1', 'truncate')}>
                                        {item.label}
                                    </span>
                                    {item.zone === value && (
                                        <Check
                                            className={cn('shrink-0', 'size-4')}
                                        />
                                    )}
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </PopoverContent>
        </Popover>
    );
}
