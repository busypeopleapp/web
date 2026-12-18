import * as React from 'react';

import {
    type ILabelFilterToken,
    labelFilterCompletion,
    LabelFilterError,
    labelFilterTokens,
    parseLabelFilter,
} from '@busypeople/lib/labels/filter';
import { sameLabelName } from '@busypeople/lib/labels/names';
import type { ILabelCategoryValues } from '@busypeople/lib/labels/types';
import { matchWords } from '@busypeople/lib/strings/match';
import {
    Popover,
    PopoverAnchor,
    PopoverContent,
} from '@busypeople/ui/components/popover';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

/** Most suggestions shown at once. */
const SUGGESTIONS = 8;

/** A suggestion: what it reads, what it inserts, a hint. */
interface ISuggestion {
    hint?: string;
    insert: string;
    key: string;
    label: string;
}

/** How each kind of token is colored. */
const TOKEN_CLASS: Record<ILabelFilterToken['kind'], string> = {
    category: cn('font-semibold', 'text-foreground'),
    error: cn(
        'decoration-destructive',
        'decoration-wavy',
        'text-destructive',
        'underline',
    ),
    keyword: cn('font-medium', 'text-violet-600', 'dark:text-violet-400'),
    name: cn('text-foreground'),
    operator: cn('text-muted-foreground'),
    paren: cn('text-muted-foreground'),
    space: '',
    value: cn('text-sky-700', 'dark:text-sky-300'),
};

const UNKNOWN = cn('decoration-destructive', 'decoration-wavy', 'underline');

/** Whether a name starts as typed, or has its words (accents ignored). */
const matches = (name: string, prefix: string) =>
    !prefix ||
    name.toLocaleLowerCase().startsWith(prefix.toLocaleLowerCase()) ||
    !!matchWords(name, prefix);

interface ILabelFilterInputProps {
    /** Its accessible name. */
    'aria-label': string;
    /** The scope's categories with their values: to complete and check. */
    categories: ILabelCategoryValues[];
    className?: string;
    /** Describes it (an error from the server…): ids. */
    describedBy?: string;
    /**
     * Where the server says it fails (an index in `value`): underlined
     * from there.
     */
    errorAt?: number;
    /** Enter pressed (with no suggestion open): apply the filter. */
    onApply?: () => void;
    onChange: (text: string) => void;
    placeholder?: string;
    value: string;
}

/**
 * A label filter typed in the full language (`not`, `and`, `or`,
 * parentheses), on one line: categories, values and keywords colored, what
 * can't be read or isn't known underlined, and completion as it's typed
 * (categories, then the category's values after `::`, `[` or `,`, then
 * `and` / `or`), taken with Enter or Tab.
 */
function LabelFilterInput({
    'aria-label': ariaLabel,
    categories,
    className,
    describedBy,
    errorAt,
    onApply,
    onChange,
    placeholder,
    value,
}: ILabelFilterInputProps) {
    const { __ } = useI18N();
    const ref = React.useRef<HTMLInputElement>(null);
    const listId = React.useId();
    const [caret, setCaret] = React.useState(value.length);
    const [scroll, setScroll] = React.useState(0);
    const [open, setOpen] = React.useState(false);
    const [active, setActive] = React.useState(0);

    const find = (name: string) =>
        categories.find((c) => sameLabelName(c.name, name));

    // What can't be read: underlined from where it fails.
    let invalid: LabelFilterError | null = null;
    try {
        parseLabelFilter(value);
    } catch (err) {
        if (err instanceof LabelFilterError) invalid = err;
    }
    // Its own check first; else where the server says it fails.
    const mark = invalid
        ? {
              end: Math.max(invalid.end, invalid.start + 1),
              start: invalid.start,
          }
        : errorAt === undefined
          ? null
          : { end: errorAt + 1, start: errorAt };
    const tokens = labelFilterTokens(value);
    // Names the scope doesn't have; a value's category is the category
    // token before its `::`.
    const unknown: boolean[] = [];
    let category: ILabelCategoryValues | undefined;
    for (const token of tokens) {
        if (token.kind === 'category') {
            category = find(token.text);
            unknown.push(!category);
        } else if (token.kind === 'value') {
            unknown.push(
                !!category &&
                    !category.values.some((v) =>
                        sameLabelName(v.name, token.text),
                    ),
            );
        } else {
            unknown.push(false);
        }
    }

    const completion = open ? labelFilterCompletion(value, caret) : null;
    let suggestions: ISuggestion[] = [];
    if (completion?.kind === 'category') {
        suggestions = [
            ...categories
                .filter((c) => matches(c.name, completion.prefix))
                .map((c) => ({
                    hint: c.description ?? undefined,
                    insert: `${c.name}::`,
                    key: `c:${c.id}`,
                    label: c.name,
                })),
            ...(matches('not', completion.prefix)
                ? [{ insert: 'not ', key: 'k:not', label: 'not' }]
                : []),
        ];
    } else if (completion?.kind === 'value') {
        const known = find(completion.category);
        suggestions = (known?.values ?? [])
            .filter((v) => matches(v.name, completion.prefix))
            .map((v) => ({
                hint: v.description ?? undefined,
                insert: v.name,
                key: `v:${v.id}`,
                label: v.name,
            }));
    } else if (completion?.kind === 'keyword') {
        suggestions = ['and', 'or']
            .filter((k) => matches(k, completion.prefix))
            .map((k) => ({ insert: `${k} `, key: `k:${k}`, label: k }));
    }
    suggestions = suggestions.slice(0, SUGGESTIONS);
    // A suggestion that's already typed in full offers nothing more.
    if (
        suggestions.length === 1 &&
        completion?.prefix.toLowerCase() === suggestions[0]!.label.toLowerCase()
    ) {
        suggestions = [];
    }
    const showing = suggestions.length > 0;
    const selected = Math.min(active, suggestions.length - 1);

    const take = (s: ISuggestion) => {
        if (!completion) return;
        const next =
            value.slice(0, completion.from) +
            s.insert +
            value.slice(completion.to);
        const at = completion.from + s.insert.length;
        onChange(next);
        setCaret(at);
        setActive(0);
        requestAnimationFrame(() => {
            ref.current?.focus();
            ref.current?.setSelectionRange(at, at);
            setScroll(ref.current?.scrollLeft ?? 0);
        });
    };

    const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.nativeEvent.isComposing) return;
        if (showing) {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                const step = e.key === 'ArrowDown' ? 1 : -1;
                setActive(
                    (selected + step + suggestions.length) % suggestions.length,
                );
                return;
            }
            if (e.key === 'Enter' || e.key === 'Tab') {
                e.preventDefault();
                take(suggestions[selected]!);
                return;
            }
            if (e.key === 'Escape') {
                e.preventDefault();
                setOpen(false);
                return;
            }
        }
        if (e.key === 'Enter') {
            e.preventDefault();
            onApply?.();
        }
    };

    const sync = () => {
        const input = ref.current;
        if (!input) return;
        setCaret(input.selectionStart ?? input.value.length);
        setScroll(input.scrollLeft);
    };

    // The same box for the text and its colored copy behind it.
    const box = cn(
        'font-mono',
        'h-9',
        'px-3',
        'py-2',
        'text-sm',
        'whitespace-pre',
    );

    return (
        <Popover open={showing}>
            <PopoverAnchor asChild>
                <div
                    className={cn(
                        'bg-background',
                        'border',
                        'focus-within:border-ring',
                        'focus-within:ring-[3px]',
                        'focus-within:ring-ring/50',
                        'overflow-hidden',
                        'relative',
                        'rounded-md',
                        'shadow-xs',

                        !!mark && 'border-destructive',
                        className,
                    )}
                    data-slot="label-filter-input"
                >
                    <div
                        aria-hidden
                        className={cn(
                            box,
                            'absolute',
                            'inset-0',
                            'pointer-events-none',
                        )}
                    >
                        <div style={{ transform: `translateX(${-scroll}px)` }}>
                            {tokens.map((token, i) => {
                                const broken =
                                    !!mark &&
                                    token.kind !== 'space' &&
                                    token.end > mark.start &&
                                    token.start < mark.end;
                                return (
                                    <span
                                        className={cn(
                                            TOKEN_CLASS[token.kind],
                                            (unknown[i] || broken) && UNKNOWN,
                                        )}
                                        data-kind={token.kind}
                                        data-unknown={unknown[i] || undefined}
                                        key={token.start}
                                    >
                                        {token.text}
                                    </span>
                                );
                            })}
                            {!value && placeholder && (
                                <span className={cn('text-muted-foreground')}>
                                    {placeholder}
                                </span>
                            )}
                        </div>
                    </div>
                    <input
                        aria-activedescendant={
                            showing
                                ? `${listId}-${suggestions[selected]!.key}`
                                : undefined
                        }
                        aria-autocomplete="list"
                        aria-controls={listId}
                        aria-describedby={describedBy}
                        aria-expanded={showing}
                        aria-invalid={!!mark || undefined}
                        aria-label={ariaLabel}
                        autoCapitalize="off"
                        autoComplete="off"
                        className={cn(
                            'bg-transparent',
                            'caret-foreground',
                            'outline-none',
                            'relative',
                            'selection:bg-primary/25',
                            'text-transparent',
                            'w-full',

                            box,
                        )}
                        role="combobox"
                        spellCheck={false}
                        value={value}
                        onBlur={() => setOpen(false)}
                        onChange={(e) => {
                            onChange(e.target.value);
                            setCaret(
                                e.target.selectionStart ??
                                    e.target.value.length,
                            );
                            setScroll(e.target.scrollLeft);
                            setActive(0);
                            setOpen(true);
                        }}
                        onFocus={() => setOpen(true)}
                        onKeyDown={onKeyDown}
                        onKeyUp={sync}
                        onScroll={sync}
                        onSelect={sync}
                    />
                </div>
            </PopoverAnchor>
            <PopoverContent
                align="start"
                className={cn('p-1', 'w-72')}
                onOpenAutoFocus={(e) => e.preventDefault()}
            >
                <ul aria-label={__('Suggestions')} id={listId} role="listbox">
                    {suggestions.map((s, i) => (
                        <li
                            aria-selected={i === selected}
                            className={cn(
                                'cursor-pointer',
                                'flex',
                                'flex-col',
                                'px-2',
                                'py-1',
                                'rounded-sm',

                                i === selected && 'bg-accent',
                            )}
                            id={`${listId}-${s.key}`}
                            key={s.key}
                            role="option"
                            onClick={() => take(s)}
                            onMouseDown={(e) => {
                                // Keeps the focus in the input.
                                e.preventDefault();
                            }}
                            onPointerMove={() => setActive(i)}
                        >
                            <span className={cn('font-mono', 'text-sm')}>
                                {s.label}
                            </span>
                            {s.hint && (
                                <span
                                    className={cn(
                                        'text-muted-foreground',
                                        'text-xs',
                                        'truncate',
                                    )}
                                >
                                    {s.hint}
                                </span>
                            )}
                        </li>
                    ))}
                </ul>
            </PopoverContent>
        </Popover>
    );
}

export { LabelFilterInput };
