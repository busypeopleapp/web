import * as React from 'react';

import { LABEL_LIGHT_TEXT, labelTextColor } from '@busypeople/lib/labels/color';
import {
    type ILabelShown,
    labelSideText,
    labelText,
} from '@busypeople/lib/labels/display';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@busypeople/ui/components/popover';
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from '@busypeople/ui/components/tooltip';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

interface ILabelChipProps {
    className?: string;
    /**
     * In a tight place (cards, board columns, table cells): each side's
     * short name where it has one, the full label in a tooltip.
     */
    compact?: boolean;
    /**
     * Never wider than its container: too long, it's cut with an ellipsis,
     * the full label in a tooltip.
     */
    fit?: boolean;
    label: ILabelShown;
    /** Clicked (to filter on it): a button. */
    onClick?: () => void;
    /** After the text, inside the chip (a remove button…). */
    trailing?: React.ReactNode;
}

/**
 * A label, `category::value`: its background goes from the category's
 * color to the value's, its text white (with a light shadow) or dark when
 * both are light. Compact, it shows the short names, the full label in a
 * tooltip; screen readers always get the full label.
 */
function LabelChip({
    className,
    compact = false,
    fit = false,
    label,
    onClick,
    trailing,
}: ILabelChipProps) {
    const full = labelText(label);
    const shortened = compact && labelText(label, true) !== full;
    const color = labelTextColor(label.category.color, label.value.color);
    const Root = onClick ? 'button' : 'span';
    const chip = (
        <Root
            aria-label={full}
            className={cn(
                'font-mono',
                'gap-0.5',
                'inline-flex',
                'items-center',
                'leading-5',
                'px-2',
                'rounded-full',
                'text-xs',
                'whitespace-nowrap',

                fit ? 'max-w-full' : 'shrink-0',
                fit && 'min-w-0',
                onClick && 'cursor-pointer',
                onClick && 'focus-visible:outline-2',
                onClick && 'focus-visible:outline-offset-2',
                onClick && 'focus-visible:outline-ring',
                onClick && 'hover:brightness-110',
                className,
            )}
            data-slot="label-chip"
            style={{
                background: `linear-gradient(90deg, ${label.category.color}, ${label.value.color})`,
                color,
                textShadow:
                    color === LABEL_LIGHT_TEXT
                        ? '0 1px 1px rgb(0 0 0 / 0.25)'
                        : undefined,
            }}
            title={fit && !shortened ? full : undefined}
            type={onClick ? 'button' : undefined}
            onClick={onClick}
        >
            <span
                aria-hidden
                className={cn('font-semibold', fit && 'truncate')}
            >
                {labelSideText(label.category, compact)}
            </span>
            <span aria-hidden className={cn('opacity-75')}>
                ::
            </span>
            <span aria-hidden className={cn(fit && 'truncate')}>
                {labelSideText(label.value, compact)}
            </span>
            {trailing}
        </Root>
    );
    if (!shortened) return chip;
    // Its own provider: a chip can be shown outside the dashboard's.
    return (
        <TooltipProvider delayDuration={200}>
            <Tooltip>
                <TooltipTrigger asChild>{chip}</TooltipTrigger>
                <TooltipContent className={cn('font-mono')}>
                    {full}
                </TooltipContent>
            </Tooltip>
        </TooltipProvider>
    );
}

interface ILabelChipsProps<T extends ILabelShown> {
    className?: string;
    /** Tight place: short names (see `LabelChip`). */
    compact?: boolean;
    /** Each cut to the room there is (see `LabelChip`). */
    fit?: boolean;
    /** The labels, in the API's order (category priority, value position). */
    labels: T[];
    /**
     * Shows at most this many, then "+n" showing the rest on hover, focus
     * or click. Unset shows them all.
     */
    max?: number;
    /** A chip clicked (to filter on it). */
    onLabelClick?: (label: T) => void;
}

/**
 * An item's labels, in the order given: the first `max`, the most
 * important categories always visible, then "+n" with the others.
 */
function LabelChips<T extends ILabelShown>({
    className,
    compact = false,
    fit = false,
    labels,
    max,
    onLabelClick,
}: ILabelChipsProps<T>) {
    const { __n, __p } = useI18N();
    const [open, setOpen] = React.useState(false);
    const shown = max === undefined ? labels : labels.slice(0, max);
    const rest = labels.slice(shown.length);
    const chip = (label: T) => (
        <LabelChip
            compact={compact}
            fit={fit}
            key={labelText(label)}
            label={label}
            onClick={onLabelClick ? () => onLabelClick(label) : undefined}
        />
    );
    return (
        <span
            aria-label={__p('labels', 'Labels')}
            className={cn(
                'flex',
                'flex-wrap',
                'gap-1',
                'items-center',
                'min-w-0',

                className,
            )}
            data-slot="label-chips"
            role="list"
        >
            {shown.map((label) => (
                <span
                    className={cn(fit && 'flex', fit && 'max-w-full')}
                    key={labelText(label)}
                    role="listitem"
                >
                    {chip(label)}
                </span>
            ))}
            {rest.length > 0 && (
                <span role="listitem">
                    <Popover open={open} onOpenChange={setOpen}>
                        <PopoverTrigger
                            aria-label={__n(
                                '%d more label',
                                '%d more labels',
                                rest.length,
                                rest.length,
                            )}
                            className={cn(
                                'border',
                                'cursor-pointer',
                                'leading-5',
                                'px-2',
                                'rounded-full',
                                'text-muted-foreground',
                                'text-xs',
                            )}
                            data-slot="label-chips-more"
                            // Inside a card: neither opens it nor drags it.
                            onClick={(e) => e.stopPropagation()}
                            onFocus={() => setOpen(true)}
                            onKeyDown={(e) => e.stopPropagation()}
                            onPointerDown={(e) => e.stopPropagation()}
                            onPointerEnter={() => setOpen(true)}
                        >
                            +{rest.length}
                        </PopoverTrigger>
                        <PopoverContent
                            className={cn(
                                'flex',
                                'flex-wrap',
                                'gap-1',
                                'max-w-xs',
                                'p-2',
                                'w-auto',
                            )}
                            onOpenAutoFocus={(event) => event.preventDefault()}
                            onPointerLeave={() => setOpen(false)}
                        >
                            {rest.map(chip)}
                        </PopoverContent>
                    </Popover>
                </span>
            )}
        </span>
    );
}

/**
 * A label as it will show, while its names are edited: in full, and in
 * tight places with its short names (when one side has one).
 */
function LabelChipPreview({
    className,
    label,
}: {
    className?: string;
    label: ILabelShown;
}) {
    const { __ } = useI18N();
    const hasShort = labelText(label, true) !== labelText(label);
    return (
        <div
            aria-label={__('Preview')}
            className={cn(
                'flex',
                'flex-wrap',
                'gap-3',
                'items-center',
                'text-muted-foreground',
                'text-xs',

                className,
            )}
            data-slot="label-chip-preview"
            role="group"
        >
            <LabelChip label={label} />
            {hasShort && (
                <span className={cn('flex', 'gap-1.5', 'items-center')}>
                    {__('In tight places:')}
                    <LabelChip compact label={label} />
                </span>
            )}
        </div>
    );
}

export { LabelChip, LabelChipPreview, LabelChips };
