import * as React from 'react';

import { cn } from '@busypeople/ui/lib/utils';

import { Check } from 'lucide-react';
import { DropdownMenu as DropdownMenuPrimitive } from 'radix-ui';

/** A menu opened from a button: actions on something. */
function DropdownMenu(
    props: React.ComponentProps<typeof DropdownMenuPrimitive.Root>,
) {
    return <DropdownMenuPrimitive.Root data-slot="dropdown-menu" {...props} />;
}

function DropdownMenuTrigger(
    props: React.ComponentProps<typeof DropdownMenuPrimitive.Trigger>,
) {
    return (
        <DropdownMenuPrimitive.Trigger
            data-slot="dropdown-menu-trigger"
            {...props}
        />
    );
}

function DropdownMenuContent({
    className,
    sideOffset = 4,
    ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Content>) {
    return (
        <DropdownMenuPrimitive.Portal>
            <DropdownMenuPrimitive.Content
                className={cn(
                    'bg-popover',
                    'border',
                    'min-w-44',
                    'p-1',
                    'rounded-md',
                    'shadow-md',
                    'text-popover-foreground',
                    'z-50',

                    className,
                )}
                data-slot="dropdown-menu-content"
                sideOffset={sideOffset}
                {...props}
            />
        </DropdownMenuPrimitive.Portal>
    );
}

/** An action; `destructive` in the warning colour (delete, trash…). */
function DropdownMenuItem({
    className,
    destructive,
    ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Item> & {
    destructive?: boolean;
}) {
    return (
        <DropdownMenuPrimitive.Item
            className={cn(
                "[&_svg:not([class*='size-'])]:size-4",
                '[&_svg]:shrink-0',
                'cursor-default',
                'data-disabled:opacity-50',
                'data-disabled:pointer-events-none',
                'flex',
                'focus:bg-accent',
                'gap-2',
                'items-center',
                'outline-none',
                'px-2',
                'py-1.5',
                'rounded-sm',
                'select-none',
                'text-sm',

                destructive
                    ? 'text-destructive'
                    : '[&_svg]:text-muted-foreground',
                className,
            )}
            data-slot="dropdown-menu-item"
            {...props}
        />
    );
}

/** One choice among several (`DropdownMenuRadioItem`). */
function DropdownMenuRadioGroup(
    props: React.ComponentProps<typeof DropdownMenuPrimitive.RadioGroup>,
) {
    return (
        <DropdownMenuPrimitive.RadioGroup
            data-slot="dropdown-menu-radio-group"
            {...props}
        />
    );
}

/** A choice, ticked when it's the one made. */
function DropdownMenuRadioItem({
    children,
    className,
    ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.RadioItem>) {
    return (
        <DropdownMenuPrimitive.RadioItem
            className={cn(
                'cursor-default',
                'data-disabled:opacity-50',
                'data-disabled:pointer-events-none',
                'flex',
                'focus:bg-accent',
                'gap-2',
                'items-center',
                'outline-none',
                'pl-8',
                'pr-2',
                'py-1.5',
                'relative',
                'rounded-sm',
                'select-none',
                'text-sm',

                className,
            )}
            data-slot="dropdown-menu-radio-item"
            {...props}
        >
            <DropdownMenuPrimitive.ItemIndicator
                className={cn('absolute', 'left-2')}
            >
                <Check className={cn('size-4')} />
            </DropdownMenuPrimitive.ItemIndicator>
            {children}
        </DropdownMenuPrimitive.RadioItem>
    );
}

function DropdownMenuSeparator({
    className,
    ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Separator>) {
    return (
        <DropdownMenuPrimitive.Separator
            className={cn(
                '-mx-1',
                'bg-border',
                'h-px',
                'my-1',

                className,
            )}
            data-slot="dropdown-menu-separator"
            {...props}
        />
    );
}

export {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
};
