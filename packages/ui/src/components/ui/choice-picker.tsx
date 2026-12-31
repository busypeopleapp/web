import * as React from 'react';

import { Button } from '@busypeople/ui/components/button';
import { Input } from '@busypeople/ui/components/input';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@busypeople/ui/components/popover';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Check, ChevronDown, X } from 'lucide-react';

/** Something to choose. */
export interface IChoice {
    description?: string;
    icon?: React.ReactNode;
    id: string;
    /** Its name, read out even when `look` shows it another way. */
    label: string;
    /** Drawn instead of its name (a label's chip). */
    look?: React.ReactNode;
}

/** Something chosen: `null` when it isn't available, undefined until known. */
export type ChosenLookup = (id: string) => IChoice | null | undefined;

interface IChoicePickerProps {
    'aria-describedby'?: string;
    'aria-invalid'?: boolean;
    /** What there is to choose for the words typed. */
    choices: IChoice[];
    disabled?: boolean;
    /** Said when there is nothing to choose. */
    empty: string;
    id?: string;
    /** The choices are being looked for. */
    loading?: boolean;
    lookup: ChosenLookup;
    /** Several can be chosen. */
    multiple?: boolean;
    onChange: (ids: string[]) => void;
    onQueryChange: (query: string) => void;
    placeholder?: string;
    query: string;
    required?: boolean;
    /** The ids chosen. */
    value: string[];
}

/**
 * Chooses one or several things in a list opened by a button, with a
 * search: the caller gives the choices for the words typed. What is chosen
 * several at a time shows under the button, each with a button to remove
 * it.
 */
function ChoicePicker({
    'aria-describedby': describedBy,
    'aria-invalid': invalid,
    choices,
    disabled,
    empty,
    id,
    loading = false,
    lookup,
    multiple = false,
    onChange,
    onQueryChange,
    placeholder,
    query,
    required,
    value,
}: IChoicePickerProps) {
    const { __, __n } = useI18N();
    const listId = React.useId();
    const valueId = React.useId();
    const [open, setOpen] = React.useState(false);
    const [active, setActive] = React.useState(0);
    const list = React.useRef<HTMLDivElement>(null);
    const trigger = React.useRef<HTMLButtonElement>(null);
    const current = Math.min(active, choices.length - 1);

    // The active choice stays in view.
    React.useEffect(() => {
        list.current
            ?.querySelector('[data-active="true"]')
            ?.scrollIntoView({ block: 'nearest' });
    }, [/* effect dep */ current]);

    const toggle = (next: boolean) => {
        setOpen(next);
        setActive(0);
        onQueryChange('');
    };

    const pick = (choice: IChoice) => {
        if (!multiple) {
            onChange([choice.id]);
            toggle(false);
        } else if (value.includes(choice.id)) {
            onChange(value.filter((one) => one !== choice.id));
        } else onChange([...value, choice.id]);
    };

    const lookOf = (one: string) => {
        const choice = lookup(one);
        if (choice === null) {
            return (
                <span className={cn('italic', 'text-destructive')}>
                    {__('Unavailable')}
                </span>
            );
        }
        if (!choice) return '…';
        return (
            <>
                {choice.icon}
                {choice.look ?? (
                    <span className={cn('truncate')}>{choice.label}</span>
                )}
            </>
        );
    };
    const nameOf = (one: string) => lookup(one)?.label ?? __('Unavailable');

    const [single] = value;
    const chosen = multiple
        ? value.length
            ? __n('%d chosen', '%d chosen', value.length, value.length)
            : null
        : single === undefined
          ? null
          : lookOf(single);

    return (
        <div
            className={cn('flex', 'flex-col', 'gap-2', 'min-w-0')}
            data-slot="choice-picker"
        >
            {/* Modal: its list scrolls inside a dialog too. */}
            <Popover modal open={open} onOpenChange={toggle}>
                <PopoverTrigger asChild>
                    <Button
                        aria-describedby={
                            [chosen && valueId, describedBy]
                                .filter(Boolean)
                                .join(' ') || undefined
                        }
                        aria-invalid={invalid || undefined}
                        aria-required={required || undefined}
                        className={cn(
                            'font-normal',
                            'justify-start',
                            'min-w-0',
                            'w-full',
                        )}
                        disabled={disabled}
                        id={id}
                        ref={trigger}
                        type="button"
                        variant="outline"
                    >
                        <span
                            className={cn(
                                'flex',
                                'gap-2',
                                'items-center',
                                'min-w-0',

                                !chosen && 'text-muted-foreground',
                            )}
                            id={valueId}
                        >
                            {chosen ?? (
                                <span className={cn('truncate')}>
                                    {placeholder || __('Choose…')}
                                </span>
                            )}
                        </span>
                        <ChevronDown
                            aria-hidden
                            className={cn(
                                'ml-auto',
                                'opacity-50',
                                'shrink-0',
                                'size-4',
                            )}
                        />
                    </Button>
                </PopoverTrigger>
                <PopoverContent
                    align="start"
                    className={cn(
                        'flex',
                        'flex-col',
                        'gap-2',
                        'min-w-60',
                        'p-2',
                        'w-(--radix-popover-trigger-width)',
                    )}
                >
                    <Input
                        aria-activedescendant={
                            choices[current]
                                ? `${listId}-${current}`
                                : undefined
                        }
                        aria-controls={listId}
                        aria-expanded
                        aria-label={__('Search')}
                        autoFocus
                        className={cn('h-8')}
                        placeholder={__('Search…')}
                        role="combobox"
                        value={query}
                        onChange={(e) => {
                            onQueryChange(e.target.value);
                            setActive(0);
                        }}
                        onKeyDown={(e) => {
                            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                                e.preventDefault();
                                if (!choices.length) return;
                                const step = e.key === 'ArrowDown' ? 1 : -1;
                                setActive(
                                    (current + step + choices.length) %
                                        choices.length,
                                );
                            } else if (e.key === 'Enter') {
                                e.preventDefault();
                                const choice = choices[current];
                                if (choice) pick(choice);
                            }
                        }}
                    />
                    <div
                        aria-label={__('Choices')}
                        aria-multiselectable={multiple || undefined}
                        className={cn('max-h-64', 'overflow-y-auto')}
                        id={listId}
                        ref={list}
                        role="listbox"
                    >
                        {choices.map((choice, i) => (
                            <div
                                aria-selected={value.includes(choice.id)}
                                className={cn(
                                    'cursor-pointer',
                                    'flex',
                                    'gap-2',
                                    'items-center',
                                    'px-2',
                                    'py-1.5',
                                    'rounded-sm',
                                    'text-sm',

                                    i === current && 'bg-accent',
                                )}
                                data-active={i === current}
                                id={`${listId}-${i}`}
                                key={choice.id}
                                role="option"
                                onClick={() => pick(choice)}
                                onPointerMove={() => setActive(i)}
                            >
                                <Check
                                    aria-hidden
                                    className={cn(
                                        'shrink-0',
                                        'size-4',
                                        !value.includes(choice.id) &&
                                            'invisible',
                                    )}
                                />
                                {choice.icon}
                                <span
                                    className={cn(
                                        'flex',
                                        'flex-col',
                                        'min-w-0',
                                    )}
                                >
                                    {choice.look ?? (
                                        <span className={cn('wrap-anywhere')}>
                                            {choice.label}
                                        </span>
                                    )}
                                    {choice.description && (
                                        <span
                                            className={cn(
                                                'text-muted-foreground',
                                                'text-xs',
                                                'wrap-anywhere',
                                            )}
                                        >
                                            {choice.description}
                                        </span>
                                    )}
                                </span>
                            </div>
                        ))}
                    </div>
                    <p
                        className={cn(
                            'px-2',
                            'text-muted-foreground',
                            'text-sm',
                            choices.length > 0 && 'sr-only',
                        )}
                        role="status"
                    >
                        {loading
                            ? __('Loading...')
                            : choices.length
                              ? ''
                              : empty}
                    </p>
                </PopoverContent>
            </Popover>
            {multiple && value.length > 0 && (
                <ul
                    aria-label={__('Chosen')}
                    className={cn('flex', 'flex-wrap', 'gap-1.5')}
                >
                    {value.map((one) => (
                        <li
                            className={cn(
                                'bg-muted',
                                'flex',
                                'gap-1.5',
                                'items-center',
                                'max-w-full',
                                'min-w-0',
                                'px-2',
                                'py-1',
                                'rounded-md',
                                'text-sm',
                            )}
                            key={one}
                        >
                            {lookOf(one)}
                            {!disabled && (
                                <button
                                    aria-label={__('Remove %s', nameOf(one))}
                                    className={cn(
                                        'cursor-pointer',
                                        'focus-visible:outline-none',
                                        'focus-visible:ring-2',
                                        'focus-visible:ring-ring',
                                        'hover:opacity-100',
                                        'opacity-70',
                                        'rounded-xs',
                                        'shrink-0',
                                    )}
                                    type="button"
                                    onClick={() => {
                                        onChange(
                                            value.filter((v) => v !== one),
                                        );
                                        trigger.current?.focus();
                                    }}
                                >
                                    <X aria-hidden className={cn('size-3.5')} />
                                </button>
                            )}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

export { ChoicePicker, type IChoicePickerProps };
