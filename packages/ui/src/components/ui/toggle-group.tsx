import * as React from 'react';

import { cn } from '@busypeople/ui/lib/utils';

import { ToggleGroup as ToggleGroupPrimitive } from 'radix-ui';

/**
 * A set of two-state buttons that can be toggled on or off, built on
 * Radix UI's ToggleGroup primitive.
 *
 * Use `type="single"` for mutually exclusive selection (like a radio
 * group) or `type="multiple"` for independent toggles.
 *
 * @defaultValue type — `'single'`
 */
function ToggleGroup({
    className,
    ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Root>) {
    return (
        <ToggleGroupPrimitive.Root
            className={cn(
                'bg-muted',
                'flex',
                'gap-1',
                'items-center',
                'p-1',
                'rounded-lg',
                'w-fit',

                className,
            )}
            data-slot="toggle-group"
            {...props}
        />
    );
}

/**
 * An individual toggle button inside a {@link ToggleGroup}.
 *
 * Styled as a pill-shaped button that highlights when active.
 */
function ToggleGroupItem({
    className,
    ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Item>) {
    return (
        <ToggleGroupPrimitive.Item
            className={cn(
                'cursor-pointer',
                'data-[state=on]:bg-background',
                'data-[state=on]:shadow-sm',
                'data-[state=on]:text-foreground',
                'disabled:cursor-not-allowed',
                'disabled:opacity-50',
                'flex',
                'flex-1',
                'focus-visible:border-ring',
                'focus-visible:ring-[3px]',
                'focus-visible:ring-ring/50',
                'gap-2',
                'h-8',
                'items-center',
                'justify-center',
                'outline-none',
                'px-3',
                'rounded-md',
                'text-muted-foreground',
                'text-sm',
                'transition-all',

                className,
            )}
            data-slot="toggle-group-item"
            {...props}
        />
    );
}

export { ToggleGroup, ToggleGroupItem };
