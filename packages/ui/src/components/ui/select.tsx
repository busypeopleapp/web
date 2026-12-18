import * as React from 'react';

import { cn } from '@busypeople/ui/lib/utils';

import { CheckIcon, ChevronDownIcon } from 'lucide-react';
import { Select as SelectPrimitive } from 'radix-ui';

/**
 * Root wrapper around the Radix Select primitive.
 * Manages open/close state and selected value.
 *
 * @example
 * ```tsx
 * <Select value={value} onValueChange={setValue}>
 *   <SelectTrigger>
 *     <SelectValue placeholder="Pick one" />
 *   </SelectTrigger>
 *   <SelectContent>
 *     <SelectItem value="a">Option A</SelectItem>
 *     <SelectItem value="b">Option B</SelectItem>
 *   </SelectContent>
 * </Select>
 * ```
 */
function Select({
    ...props
}: React.ComponentProps<typeof SelectPrimitive.Root>) {
    return <SelectPrimitive.Root data-slot="select" {...props} />;
}

/** Groups related {@link SelectItem} elements with an optional {@link SelectLabel}. */
function SelectGroup({
    ...props
}: React.ComponentProps<typeof SelectPrimitive.Group>) {
    return <SelectPrimitive.Group data-slot="select-group" {...props} />;
}

/** Displays the currently selected value, or a placeholder when nothing is selected. */
function SelectValue({
    ...props
}: React.ComponentProps<typeof SelectPrimitive.Value>) {
    return <SelectPrimitive.Value data-slot="select-value" {...props} />;
}

/** Button that opens the dropdown and shows the current {@link SelectValue}. */
function SelectTrigger({
    children,
    className,
    ...props
}: React.ComponentProps<typeof SelectPrimitive.Trigger>) {
    return (
        <SelectPrimitive.Trigger
            className={cn(
                '*:data-placeholder:text-muted-foreground',
                'aria-invalid:border-destructive',
                'aria-invalid:ring-destructive/20',
                'bg-transparent',
                'border',
                'border-input',
                'dark:aria-invalid:ring-destructive/40',
                'data-[size=default]:h-9',
                'data-[size=sm]:h-8',
                'disabled:cursor-not-allowed',
                'disabled:opacity-50',
                'flex',
                'focus-visible:border-ring',
                'focus-visible:ring-[3px]',
                'focus-visible:ring-ring/50',
                'gap-2',
                'items-center',
                'outline-none',
                'px-3',
                'py-2',
                'rounded-md',
                'shadow-xs',
                'text-sm',
                'w-full',
                'whitespace-nowrap',

                className,
            )}
            data-slot="select-trigger"
            {...props}
        >
            <span className={cn('min-w-0', 'truncate')}>{children}</span>
            <SelectPrimitive.Icon asChild>
                <ChevronDownIcon
                    className={cn('ml-auto', 'opacity-50', 'size-4')}
                />
            </SelectPrimitive.Icon>
        </SelectPrimitive.Trigger>
    );
}

/** Portaled dropdown panel containing the selectable items. */
function SelectContent({
    children,
    className,
    position = 'popper',
    ...props
}: React.ComponentProps<typeof SelectPrimitive.Content>) {
    return (
        <SelectPrimitive.Portal>
            <SelectPrimitive.Content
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
                    'data-[state=open]:fade-in-0',
                    'data-[state=open]:zoom-in-95',
                    'fade-in-0',
                    'max-h-(--radix-select-content-available-height)',
                    'min-w-(--radix-select-trigger-width)',
                    'overflow-x-hidden',
                    'overflow-y-auto',
                    'relative',
                    'rounded-md',
                    'shadow-md',
                    'text-popover-foreground',
                    'z-50',

                    position === 'popper' &&
                        cn(
                            'data-[side=bottom]:translate-y-1',
                            'data-[side=left]:-translate-x-1',
                            'data-[side=right]:translate-x-1',
                            'data-[side=top]:-translate-y-1',
                        ),
                    className,
                )}
                data-slot="select-content"
                position={position}
                {...props}
            >
                <SelectPrimitive.Viewport
                    className={cn(
                        'p-1',
                        position === 'popper' &&
                            cn(
                                'h-(--radix-select-trigger-height)',
                                'w-full',
                                'min-w-(--radix-select-trigger-width)',
                            ),
                    )}
                >
                    {children}
                </SelectPrimitive.Viewport>
            </SelectPrimitive.Content>
        </SelectPrimitive.Portal>
    );
}

/** Non-interactive heading label inside a {@link SelectGroup}. */
function SelectLabel({
    className,
    ...props
}: React.ComponentProps<typeof SelectPrimitive.Label>) {
    return (
        <SelectPrimitive.Label
            className={cn(
                'font-medium',
                'px-2',
                'py-1.5',
                'text-sm',

                className,
            )}
            data-slot="select-label"
            {...props}
        />
    );
}

/** Selectable option inside a {@link SelectContent}. Shows a check indicator when active. */
function SelectItem({
    children,
    className,
    ...props
}: React.ComponentProps<typeof SelectPrimitive.Item>) {
    return (
        <SelectPrimitive.Item
            className={cn(
                'cursor-default',
                'data-disabled:opacity-50',
                'data-disabled:pointer-events-none',
                'flex',
                'focus:bg-accent',
                'focus:text-accent-foreground',
                'gap-2',
                'items-center',
                'outline-hidden',
                'px-2',
                'py-1.5',
                'relative',
                'rounded-sm',
                'select-none',
                'text-sm',
                'w-full',

                className,
            )}
            data-slot="select-item"
            {...props}
        >
            <span
                className={cn(
                    'flex',
                    'items-center',
                    'justify-center',
                    'size-3.5',
                )}
            >
                <SelectPrimitive.ItemIndicator>
                    <CheckIcon className={cn('size-3.5')} />
                </SelectPrimitive.ItemIndicator>
            </span>
            <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
        </SelectPrimitive.Item>
    );
}

/** Horizontal divider between select items or groups. */
function SelectSeparator({
    className,
    ...props
}: React.ComponentProps<typeof SelectPrimitive.Separator>) {
    return (
        <SelectPrimitive.Separator
            className={cn(
                '-mx-1',
                'bg-muted',
                'h-px',
                'my-1',
                'pointer-events-none',

                className,
            )}
            data-slot="select-separator"
            {...props}
        />
    );
}

export {
    Select,
    SelectContent,
    SelectGroup,
    SelectItem,
    SelectLabel,
    SelectSeparator,
    SelectTrigger,
    SelectValue,
};
