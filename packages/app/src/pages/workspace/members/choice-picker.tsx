import * as React from 'react';

import { Badge } from '@busypeople/ui/components/badge';
import { Button } from '@busypeople/ui/components/button';
import { Checkbox } from '@busypeople/ui/components/checkbox';
import { Input } from '@busypeople/ui/components/input';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@busypeople/ui/components/popover';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { ChevronsUpDown, X } from 'lucide-react';

/** From this many choices, a filter shows above them. */
const FILTER_FROM = 8;

interface IChoicePickerProps {
    /** The trigger's id, for its label. */
    id?: string;
    invalid?: boolean;
    onChange: (ids: string[]) => void;
    /** What can be picked, in the order shown. `null` while read. */
    options: null | { id: string; name: string }[];
    value: string[];
}

/**
 * Several choices among a list (projects, groups): those picked as chips
 * to take out, the list in a popover with a box each, filtered by name
 * when long.
 */
export function ChoicePicker({
    id,
    invalid,
    onChange,
    options,
    value,
}: IChoicePickerProps) {
    const { __, __n } = useI18N();
    const [filter, setFilter] = React.useState('');
    const picked = new Set(value);
    const byId = new Map((options ?? []).map((o) => [o.id, o]));
    const f = filter.trim().toLocaleLowerCase();
    const shown = (options ?? []).filter(
        (o) => !f || o.name.toLocaleLowerCase().includes(f),
    );
    const toggle = (choice: string) =>
        onChange(
            picked.has(choice)
                ? value.filter((v) => v !== choice)
                : [...value, choice],
        );

    return (
        <div className={cn('flex', 'flex-col', 'gap-2')}>
            <Popover onOpenChange={(open) => !open && setFilter('')}>
                <PopoverTrigger asChild>
                    <Button
                        aria-invalid={invalid}
                        className={cn('justify-between', 'w-full')}
                        disabled={!options?.length}
                        id={id}
                        type="button"
                        variant="outline"
                    >
                        <span className={cn('text-muted-foreground')}>
                            {!options
                                ? __('Loading…')
                                : !options.length
                                  ? __('None to choose from')
                                  : value.length
                                    ? __n(
                                          '%d chosen',
                                          '%d chosen',
                                          value.length,
                                          value.length,
                                      )
                                    : __('Choose…')}
                        </span>
                        <ChevronsUpDown
                            aria-hidden
                            className={cn('opacity-50', 'size-4')}
                        />
                    </Button>
                </PopoverTrigger>
                <PopoverContent
                    align="start"
                    className={cn('p-1', 'w-(--radix-popover-trigger-width)')}
                >
                    {(options?.length ?? 0) >= FILTER_FROM && (
                        <Input
                            aria-label={__('Filter')}
                            className={cn('mb-1')}
                            placeholder={__('Filter…')}
                            value={filter}
                            onChange={(e) => setFilter(e.target.value)}
                        />
                    )}
                    <ul
                        className={cn(
                            'flex',
                            'flex-col',
                            'max-h-64',
                            'overflow-y-auto',
                        )}
                    >
                        {shown.map((o) => (
                            <li key={o.id}>
                                <label
                                    className={cn(
                                        'cursor-pointer',
                                        'flex',
                                        'gap-2',
                                        'hover:bg-accent',
                                        'items-center',
                                        'px-2',
                                        'py-1.5',
                                        'rounded-sm',
                                        'text-sm',
                                    )}
                                >
                                    <Checkbox
                                        checked={picked.has(o.id)}
                                        onCheckedChange={() => toggle(o.id)}
                                    />
                                    <span className={cn('truncate')}>
                                        {o.name}
                                    </span>
                                </label>
                            </li>
                        ))}
                        {!shown.length && (
                            <li
                                className={cn(
                                    'px-2',
                                    'py-1.5',
                                    'text-muted-foreground',
                                    'text-sm',
                                )}
                            >
                                {__('Nothing matches.')}
                            </li>
                        )}
                    </ul>
                </PopoverContent>
            </Popover>
            {value.length > 0 && (
                <ul className={cn('flex', 'flex-wrap', 'gap-1')}>
                    {value.map((v) => (
                        <li key={v}>
                            <Badge
                                className={cn('gap-1', 'pr-1')}
                                variant="secondary"
                            >
                                {byId.get(v)?.name ?? '…'}
                                <button
                                    aria-label={__(
                                        'Take %s out',
                                        byId.get(v)?.name ?? '',
                                    )}
                                    className={cn(
                                        'hover:text-foreground',
                                        'text-muted-foreground',
                                    )}
                                    type="button"
                                    onClick={() => toggle(v)}
                                >
                                    <X aria-hidden className={cn('size-3')} />
                                </button>
                            </Badge>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
