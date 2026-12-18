import * as React from 'react';

import { cn } from '@busypeople/ui/lib/utils';

import { Popover as PopoverPrimitive } from 'radix-ui';

/** Root component that manages popover open/close state. */
function Popover({
    ...props
}: React.ComponentProps<typeof PopoverPrimitive.Root>) {
    return <PopoverPrimitive.Root data-slot="popover" {...props} />;
}

/** Element that toggles the popover on click. */
function PopoverTrigger({
    ...props
}: React.ComponentProps<typeof PopoverPrimitive.Trigger>) {
    return <PopoverPrimitive.Trigger data-slot="popover-trigger" {...props} />;
}

/** An optional anchor element to position the popover relative to. */
function PopoverAnchor({
    ...props
}: React.ComponentProps<typeof PopoverPrimitive.Anchor>) {
    return <PopoverPrimitive.Anchor data-slot="popover-anchor" {...props} />;
}

/**
 * Portaled floating panel that appears next to the trigger.
 *
 * @param align     - Horizontal alignment relative to the trigger (defaults to "center").
 * @param sideOffset - Distance in px between the content and the trigger (defaults to 4).
 */
function PopoverContent({
    align = 'center',
    className,
    sideOffset = 4,
    ...props
}: React.ComponentProps<typeof PopoverPrimitive.Content>) {
    return (
        <PopoverPrimitive.Portal>
            <PopoverPrimitive.Content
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
                    'w-auto',
                    'z-50',
                    'zoom-in-95',

                    className,
                )}
                data-slot="popover-content"
                sideOffset={sideOffset}
                {...props}
            />
        </PopoverPrimitive.Portal>
    );
}

export { Popover, PopoverAnchor, PopoverContent, PopoverTrigger };
