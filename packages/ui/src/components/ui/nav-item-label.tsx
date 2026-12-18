import * as React from 'react';

import { fitAfter } from '@busypeople/lib/geometry/fit';
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@busypeople/ui/components/tooltip';
import { cn } from '@busypeople/ui/lib/utils';

/** Space between the label and each mark, in pixels (`gap-1.5`). */
const GAP = 6;

/** A small sign after an item's label: an icon or a coloured dot. */
export interface INavItemMark {
    /** An icon (a call going on); none: a dot. */
    icon?: React.ComponentType<React.SVGProps<SVGSVGElement>>;
    key: string;
    /** Said to screen readers. */
    label: string;
    /** The dot's colour: primary (something new) or muted (a draft). */
    tone?: 'muted' | 'primary';
}

/** Its label in a tooltip, when it has one. */
export function MarkTooltip({
    children,
    label,
}: {
    children: React.ReactElement;
    label?: string;
}) {
    if (!label) return children;
    return (
        <Tooltip>
            <TooltipTrigger asChild>{children}</TooltipTrigger>
            <TooltipContent>{label}</TooltipContent>
        </Tooltip>
    );
}

const markWidth = (mark: INavItemMark) => (mark.icon ? 14 : 8);

/**
 * An item's label, then its marks (most important first) as many as fit
 * once the whole label is shown: the label is cut short only when no mark
 * is left. Measured again as the sidebar is resized.
 */
export function NavItemLabel({
    label,
    marks,
}: {
    label: string;
    marks: INavItemMark[];
}) {
    const box = React.useRef<HTMLSpanElement>(null);
    const text = React.useRef<HTMLSpanElement>(null);
    const [shown, setShown] = React.useState(marks.length);
    const widths = marks.map(markWidth).join(',');

    React.useLayoutEffect(() => {
        const container = box.current;
        const name = text.current;
        if (!container || !name) return;
        const measure = () =>
            setShown(
                fitAfter(
                    container.clientWidth,
                    // Its whole width, even while cut short.
                    name.scrollWidth,
                    widths ? widths.split(',').map(Number) : [],
                    GAP,
                ),
            );
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(container);
        return () => observer.disconnect();
    }, [/* effect dep */ label, widths]);

    return (
        <span
            className={cn(
                'flex',
                'flex-1',
                'gap-1.5',
                'items-center',
                'min-w-0',
            )}
            ref={box}
        >
            <span className={cn('min-w-0', 'truncate')} ref={text}>
                {label}
            </span>
            {marks.slice(0, shown).map((mark) => {
                const Icon = mark.icon;
                return (
                    <MarkTooltip key={mark.key} label={mark.label}>
                        {Icon ? (
                            <Icon
                                aria-label={mark.label}
                                className={cn('shrink-0', 'size-3.5')}
                                data-slot="nav-mark"
                                role="img"
                            />
                        ) : (
                            <span
                                aria-label={mark.label}
                                className={cn(
                                    'rounded-full',
                                    'shrink-0',
                                    'size-2',
                                    mark.tone === 'muted'
                                        ? 'bg-muted-foreground/50'
                                        : 'bg-primary',
                                )}
                                data-slot="nav-mark"
                                role="img"
                            />
                        )}
                    </MarkTooltip>
                );
            })}
        </span>
    );
}
