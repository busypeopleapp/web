import * as React from 'react';

import { cn } from '@busypeople/ui/lib/utils';

import { Tooltip as TooltipPrimitive } from 'radix-ui';

/**
 * Wraps a subtree and configures shared tooltip timing.
 *
 * @param delayDuration - Milliseconds before a tooltip opens (defaults to 0).
 */
function TooltipProvider({
    delayDuration = 0,
    ...props
}: React.ComponentProps<typeof TooltipPrimitive.Provider>) {
    return (
        <TooltipPrimitive.Provider
            data-slot="tooltip-provider"
            delayDuration={delayDuration}
            {...props}
        />
    );
}

/** Root component that pairs a trigger with its tooltip content. */
function Tooltip({
    ...props
}: React.ComponentProps<typeof TooltipPrimitive.Root>) {
    return <TooltipPrimitive.Root data-slot="tooltip" {...props} />;
}

/** Element that activates the tooltip on hover or focus. */
function TooltipTrigger({
    ...props
}: React.ComponentProps<typeof TooltipPrimitive.Trigger>) {
    return <TooltipPrimitive.Trigger data-slot="tooltip-trigger" {...props} />;
}

/**
 * Portaled popup that appears next to the trigger.
 *
 * Rendered via a Radix Portal so it escapes parent overflow.
 * Includes an arrow indicator pointing at the trigger.
 *
 * @param sideOffset - Distance in px between the content and the trigger (defaults to 0).
 */
function TooltipContent({
    children,
    className,
    sideOffset = 0,
    ...props
}: React.ComponentProps<typeof TooltipPrimitive.Content>) {
    return (
        <TooltipPrimitive.Portal>
            <TooltipPrimitive.Content
                className={cn(
                    'animate-in',
                    'bg-foreground',
                    'data-[side=bottom]:slide-in-from-top-2',
                    'data-[side=left]:slide-in-from-right-2',
                    'data-[side=right]:slide-in-from-left-2',
                    'data-[side=top]:slide-in-from-bottom-2',
                    'data-[state=closed]:animate-out',
                    'data-[state=closed]:fade-out-0',
                    'data-[state=closed]:zoom-out-95',
                    'fade-in-0',
                    'origin-(--radix-tooltip-content-transform-origin)',
                    'px-3',
                    'py-1.5',
                    'rounded-md',
                    'text-background',
                    'text-balance',
                    'text-xs',
                    'w-fit',
                    'z-50',
                    'zoom-in-95',

                    className,
                )}
                data-slot="tooltip-content"
                sideOffset={sideOffset}
                {...props}
            >
                {children}
                <TooltipPrimitive.Arrow
                    className={cn(
                        'bg-foreground',
                        'fill-foreground',
                        'rotate-45',
                        'rounded-xs',
                        'size-2.5',
                        'translate-y-[calc(-50%-2px)]',
                        'z-50',
                    )}
                />
            </TooltipPrimitive.Content>
        </TooltipPrimitive.Portal>
    );
}

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider };
