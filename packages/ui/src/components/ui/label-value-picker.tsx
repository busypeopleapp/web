import * as React from 'react';

import { sameLabelName } from '@busypeople/lib/labels/names';
import type {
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
import { cn } from '@busypeople/ui/lib/utils';

import { Check, ChevronDown, X } from 'lucide-react';

/** Space between chips, and room kept for "+n", in pixels. */
const CHIP_GAP = 4;
const MORE_WIDTH = 32;

/**
 * Chips on one line: as many as fit whole, then "+n" for the others
 * (all listed in the picker's popup). Measured again as the room changes.
 */
function FittedChips({
    category,
    values,
}: {
    category: ILabelCategoryValues;
    values: ILabelValue[];
}) {
    const box = React.useRef<HTMLSpanElement>(null);
    const ruler = React.useRef<HTMLSpanElement>(null);
    const [shown, setShown] = React.useState(values.length);
    const key = values.map((v) => v.id).join(',');

    React.useLayoutEffect(() => {
        const container = box.current;
        const layer = ruler.current;
        if (!container || !layer) return;
        const fit = () => {
            const widths = [...layer.children].map(
                (c) => (c as HTMLElement).offsetWidth,
            );
            const room = container.clientWidth;
            let used = 0;
            let count = 0;
            for (let i = 0; i < widths.length; i += 1) {
                const width = widths[i]! + (i ? CHIP_GAP : 0);
                const reserve =
                    i < widths.length - 1 ? CHIP_GAP + MORE_WIDTH : 0;
                if (used + width + reserve > room) break;
                used += width;
                count += 1;
            }
            setShown(count);
        };
        fit();
        const observer = new ResizeObserver(fit);
        observer.observe(container);
        return () => observer.disconnect();
    }, [/* effect dep */ key]);

    const rest = values.length - shown;
    return (
        <span
            className={cn(
                'flex',
                'flex-1',
                'gap-1',
                'items-center',
                'min-w-0',
                'overflow-hidden',
                'relative',
            )}
            ref={box}
        >
            {/* Drawn unseen, to measure each chip. */}
            <span
                aria-hidden
                className={cn(
                    'absolute',
                    'flex',
                    'gap-1',
                    'invisible',
                    'left-0',
                    'pointer-events-none',
                    'top-0',
                )}
                ref={ruler}
            >
                {values.map((v) => (
                    <LabelChip
                        compact
                        key={v.id}
                        label={{ category, value: v }}
                    />
                ))}
            </span>
            {values.slice(0, shown).map((v) => (
                <LabelChip compact key={v.id} label={{ category, value: v }} />
            ))}
            {rest > 0 && (
                <span
                    className={cn(
                        'border',
                        'leading-5',
                        'px-2',
                        'rounded-full',
                        'shrink-0',
                        'text-muted-foreground',
                        'text-xs',
                    )}
                >
                    +{rest}
                </span>
            )}
        </span>
    );
}

/**
 * A category's values to pick from, searched as typed (accents and case
 * ignored): one (`multiple` off: picking replaces it) or several, with
 * the arrow keys and Enter.
 */
function LabelValuePicker({
    category,
    disabled = false,
    full = false,
    inline = false,
    label,
    multiple,
    onChange,
    selected,
}: {
    category: ILabelCategoryValues;
    /** Shown only: its button opens nothing. */
    disabled?: boolean;
    /** No value can be added (the item's limit reached); some can go. */
    full?: boolean;
    /**
     * Inside something bordered (a filter chip): no field look of its own.
     * Otherwise it reads as a field to click, like a select.
     */
    inline?: boolean;
    /** The button's accessible name. */
    label: string;
    multiple: boolean;
    onChange: (values: string[]) => void;
    /** The values picked, by name. */
    selected: string[];
}) {
    const { __, __p } = useI18N();
    const [open, setOpen] = React.useState(false);
    const [query, setQuery] = React.useState('');
    const [active, setActive] = React.useState(0);
    const listId = React.useId();
    const shown = category.values.filter(
        (v) =>
            !query.trim() ||
            matchWords(v.name, query) ||
            (v.short && matchWords(v.short, query)),
    );
    const current = Math.min(active, shown.length - 1);
    const isSelected = (v: ILabelValue) =>
        selected.some((s) => sameLabelName(s, v.name));
    // At the limit, only a picked value (or a swap) can be chosen.
    const blocked = (v: ILabelValue) => full && multiple && !isSelected(v);
    const pick = (v: ILabelValue) => {
        if (blocked(v)) return;
        if (!multiple) {
            onChange([v.name]);
            setOpen(false);
            return;
        }
        onChange(
            isSelected(v)
                ? selected.filter((s) => !sameLabelName(s, v.name))
                : [...selected, v.name],
        );
    };
    const chosen = category.values.filter(isSelected);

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
                <Button
                    aria-label={label}
                    className={cn(
                        'max-w-full',
                        'min-w-0',
                        'px-2',
                        'py-1',
                        'shrink',
                        'text-left',

                        inline && 'flex-1',
                        inline && 'justify-start',
                        inline ? 'whitespace-nowrap' : 'whitespace-normal',
                        inline && 'h-7',
                        !inline && 'h-auto',
                        !inline && 'min-h-8',
                        !inline && 'font-normal',
                        !inline && 'justify-between',
                        // As wide as a select, in a column that wide.
                        !inline && 'min-w-[min(10rem,100%)]',
                    )}
                    disabled={disabled}
                    size="sm"
                    type="button"
                    variant={inline ? 'ghost' : 'outline'}
                >
                    {chosen.length && inline ? (
                        <FittedChips category={category} values={chosen} />
                    ) : chosen.length ? (
                        <span
                            className={cn(
                                'flex',
                                'flex-wrap',
                                'gap-1',
                                'min-w-0',
                            )}
                        >
                            {chosen.map((v) => (
                                <LabelChip
                                    compact
                                    fit
                                    key={v.id}
                                    label={{ category, value: v }}
                                />
                            ))}
                        </span>
                    ) : (
                        <span
                            className={cn(
                                'min-w-0',
                                'text-muted-foreground',
                                'truncate',
                            )}
                        >
                            {multiple
                                ? __('Choose values…')
                                : __('Choose a value…')}
                        </span>
                    )}
                    {!inline && (
                        <ChevronDown
                            aria-hidden
                            className={cn('opacity-50', 'shrink-0', 'size-4')}
                        />
                    )}
                </Button>
            </PopoverTrigger>
            <PopoverContent
                align="start"
                className={cn('flex', 'flex-col', 'gap-2', 'p-2', 'w-72')}
            >
                {multiple && chosen.length > 0 && (
                    <div
                        aria-label={__p('label-values', 'Chosen')}
                        className={cn(
                            'border-b',
                            'flex',
                            'flex-wrap',
                            'gap-1',
                            'max-h-28',
                            'overflow-y-auto',
                            'pb-2',
                        )}
                        role="group"
                    >
                        {chosen.map((v) => (
                            <LabelChip
                                fit
                                key={v.id}
                                label={{ category, value: v }}
                                trailing={
                                    <button
                                        aria-label={__('Remove %s', v.name)}
                                        className={cn(
                                            'cursor-pointer',
                                            'hover:opacity-100',
                                            'ml-0.5',
                                            'opacity-75',
                                        )}
                                        type="button"
                                        onClick={() => pick(v)}
                                    >
                                        <X
                                            aria-hidden
                                            className={cn('size-3')}
                                        />
                                    </button>
                                }
                            />
                        ))}
                    </div>
                )}
                <Input
                    aria-activedescendant={
                        shown[current]
                            ? `${listId}-${shown[current].id}`
                            : undefined
                    }
                    aria-controls={listId}
                    aria-expanded
                    aria-label={__('Search values')}
                    autoFocus
                    className={cn('h-8')}
                    placeholder={__('Search…')}
                    role="combobox"
                    value={query}
                    onChange={(e) => {
                        setQuery(e.target.value);
                        setActive(0);
                    }}
                    onKeyDown={(e) => {
                        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                            e.preventDefault();
                            if (!shown.length) return;
                            const step = e.key === 'ArrowDown' ? 1 : -1;
                            setActive(
                                (current + step + shown.length) % shown.length,
                            );
                        } else if (e.key === 'Enter') {
                            e.preventDefault();
                            if (shown[current]) pick(shown[current]);
                        }
                    }}
                />
                <ul
                    aria-label={category.name}
                    aria-multiselectable={multiple || undefined}
                    className={cn('max-h-60', 'overflow-y-auto')}
                    id={listId}
                    role="listbox"
                >
                    {shown.map((v, i) => (
                        <li
                            aria-disabled={blocked(v) || undefined}
                            aria-selected={isSelected(v)}
                            className={cn(
                                'cursor-pointer',
                                'flex',
                                'gap-2',
                                'items-center',
                                'px-2',
                                'py-1',
                                'rounded-sm',

                                i === current && 'bg-accent',
                                blocked(v) && 'cursor-not-allowed',
                                blocked(v) && 'opacity-50',
                            )}
                            id={`${listId}-${v.id}`}
                            key={v.id}
                            role="option"
                            onClick={() => pick(v)}
                            onPointerMove={() => setActive(i)}
                        >
                            <Check
                                aria-hidden
                                className={cn(
                                    'shrink-0',
                                    'size-4',
                                    !isSelected(v) && 'invisible',
                                )}
                            />
                            <LabelChip fit label={{ category, value: v }} />
                        </li>
                    ))}
                </ul>
                {full && multiple && (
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
                {shown.length === 0 && (
                    <p
                        className={cn(
                            'px-2',
                            'text-muted-foreground',
                            'text-sm',
                        )}
                        role="status"
                    >
                        {__('No value matches.')}
                    </p>
                )}
            </PopoverContent>
        </Popover>
    );
}

export { LabelValuePicker };
