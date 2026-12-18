import * as React from 'react';

import { cn } from '@busypeople/ui/lib/utils';

import { HoverCard as HoverCardPrimitive } from 'radix-ui';

/**
 * Root component that pairs a trigger with its hover-card content.
 *
 * @param openDelay  - Milliseconds the trigger must be hovered before the
 *                     card opens (defaults to 200).
 * @param closeDelay - Milliseconds before the card closes after the trigger
 *                     or content is left (defaults to 100).
 */
function HoverCard({
    closeDelay = 100,
    openDelay = 200,
    ...props
}: React.ComponentProps<typeof HoverCardPrimitive.Root>) {
    return (
        <HoverCardPrimitive.Root
            closeDelay={closeDelay}
            data-slot="hover-card"
            openDelay={openDelay}
            {...props}
        />
    );
}

/** Element that activates the hover-card on hover or focus. */
function HoverCardTrigger({
    ...props
}: React.ComponentProps<typeof HoverCardPrimitive.Trigger>) {
    return (
        <HoverCardPrimitive.Trigger data-slot="hover-card-trigger" {...props} />
    );
}

/**
 * Portaled floating panel that appears next to the trigger.
 *
 * @param align     - Horizontal alignment relative to the trigger (defaults to "center").
 * @param sideOffset - Distance in px between the content and the trigger (defaults to 4).
 */
function HoverCardContent({
    align = 'center',
    className,
    sideOffset = 4,
    ...props
}: React.ComponentProps<typeof HoverCardPrimitive.Content>) {
    return (
        <HoverCardPrimitive.Portal>
            <HoverCardPrimitive.Content
                align={align}
                className={cn(
                    'animate-in',
                    'bg-popover',
                    'border',
                    'data-[side=bottom]:slide-in-from-top-2',
                    'data-[side=left]:slide-in-from-right-2',
                    'data-[side=right]:slide-in-from-left-2',
                    'data-[side=top]:slide-in-from-bottom-2',
                    'data-[state=closed]:animate-out',
                    'data-[state=closed]:fade-out-0',
                    'data-[state=closed]:zoom-out-95',
                    'fade-in-0',
                    'outline-none',
                    'p-4',
                    'rounded-md',
                    'shadow-md',
                    'text-popover-foreground',
                    'w-64',
                    'z-50',
                    'zoom-in-95',

                    className,
                )}
                data-slot="hover-card-content"
                sideOffset={sideOffset}
                {...props}
            />
        </HoverCardPrimitive.Portal>
    );
}

export { HoverCard, HoverCardContent, HoverCardTrigger };
