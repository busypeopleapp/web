import * as React from 'react';

import { cn } from '@busypeople/ui/lib/utils';

import { ScrollArea as ScrollAreaPrimitive } from 'radix-ui';

function useOverflowSentinel(): [boolean, React.RefCallback<HTMLElement>] {
    const [hidden, setHidden] = React.useState(false);

    const ref: React.RefCallback<HTMLElement> = React.useCallback((node) => {
        if (!node) return;
        const observer = new IntersectionObserver(
            ([entry]) => setHidden(!entry.isIntersecting),
            { threshold: 1 },
        );
        observer.observe(node);
        return () => observer.disconnect();
    }, []);

    return [hidden, ref];
}

const OverflowEllipsis = () => (
    <div
        className={cn('text-center', 'text-muted-foreground', 'text-xs')}
        data-slot="scroll-area-overflow"
    >
        &hellip;
    </div>
);

/**
 * Custom scrollable container built on the Radix scroll-area primitive.
 * Renders a viewport with styled scrollbars that replace the native browser scrollbar.
 * Includes a vertical {@link ScrollBar} by default.
 *
 * @param overflowIndicator - When true, shows "..." indicators above and/or below
 *   the scroll area when content overflows in that direction.
 *
 * @example
 * ```tsx
 * <ScrollArea className="h-48 w-64" overflowIndicator>
 *   <div>Scrollable content here...</div>
 * </ScrollArea>
 * ```
 */
function ScrollArea({
    children,
    className,
    overflowIndicator = false,
    ...props
}: React.ComponentProps<typeof ScrollAreaPrimitive.Root> & {
    overflowIndicator?: boolean;
}) {
    const [overflowTop, topSentinelRef] = useOverflowSentinel();
    const [overflowBottom, bottomSentinelRef] = useOverflowSentinel();

    return (
        <div className={cn('flex', 'flex-col', 'min-h-0')}>
            {overflowIndicator && overflowTop && <OverflowEllipsis />}
            <ScrollAreaPrimitive.Root
                className={cn('relative', 'flex-auto', 'min-h-0', className)}
                data-slot="scroll-area"
                {...props}
            >
                <ScrollAreaPrimitive.Viewport
                    className={cn(
                        'focus-visible:outline-1',
                        'focus-visible:ring-[3px]',
                        'focus-visible:ring-ring/50',
                        'outline-none',
                        'rounded-[inherit]',
                        'size-full',
                        'transition-[color,box-shadow]',
                    )}
                    data-slot="scroll-area-viewport"
                >
                    {overflowIndicator && <div ref={topSentinelRef} />}
                    {children}
                    {overflowIndicator && <div ref={bottomSentinelRef} />}
                </ScrollAreaPrimitive.Viewport>
                <ScrollBar />
                <ScrollAreaPrimitive.Corner />
            </ScrollAreaPrimitive.Root>
            {overflowIndicator && overflowBottom && <OverflowEllipsis />}
        </div>
    );
}

/**
 * Styled scrollbar track and thumb for {@link ScrollArea}.
 * Supports `"vertical"` (default) and `"horizontal"` orientations.
 */
function ScrollBar({
    className,
    orientation = 'vertical',
    ...props
}: React.ComponentProps<typeof ScrollAreaPrimitive.ScrollAreaScrollbar>) {
    return (
        <ScrollAreaPrimitive.ScrollAreaScrollbar
            className={cn(
                'flex',
                'p-px',
                'select-none',
                'touch-none',
                'transition-colors',

                orientation === 'vertical' &&
                    'h-full w-2.5 border-l border-l-transparent',
                orientation === 'horizontal' &&
                    'h-2.5 flex-col border-t border-t-transparent',
                className,
            )}
            data-slot="scroll-area-scrollbar"
            orientation={orientation}
            {...props}
        >
            <ScrollAreaPrimitive.ScrollAreaThumb
                className={cn(
                    'bg-border',
                    'flex-1',
                    'relative',
                    'rounded-full',
                )}
                data-slot="scroll-area-thumb"
            />
        </ScrollAreaPrimitive.ScrollAreaScrollbar>
    );
}

export { ScrollArea, ScrollBar };
