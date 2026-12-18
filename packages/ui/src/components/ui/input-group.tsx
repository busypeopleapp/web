import * as React from 'react';

import { Button } from '@busypeople/ui/components/button';
import { IInputProps, Input } from '@busypeople/ui/components/input';
import { Textarea } from '@busypeople/ui/components/textarea';
import { cn } from '@busypeople/ui/lib/utils';

import { cva, type VariantProps } from 'class-variance-authority';

/**
 * A container that visually groups an input (or textarea) with addon
 * elements such as icons, text, or buttons.
 *
 * Compose with {@link InputGroupInput} or {@link InputGroupTextarea}
 * as the control, and {@link InputGroupAddon} for decorative slots.
 */
function InputGroup({ className, ...props }: React.ComponentProps<'div'>) {
    return (
        <div
            className={cn(
                'border',
                'border-input',
                'dark:bg-input/30',
                'dark:has-[[data-slot][aria-invalid=true]]:ring-destructive/40',
                'flex',
                'group/input-group',
                'h-9',
                'has-[>[data-align=block-end]]:[&>input]:pt-3',
                'has-[>[data-align=block-end]]:flex-col',
                'has-[>[data-align=block-end]]:h-auto',
                'has-[>[data-align=block-start]]:[&>input]:pb-3',
                'has-[>[data-align=block-start]]:flex-col',
                'has-[>[data-align=block-start]]:h-auto',
                'has-[>[data-align=inline-end]]:[&>input]:pr-2',
                'has-[>[data-align=inline-start]]:[&>input]:pl-2',
                'has-[>textarea]:h-auto',
                'has-[[data-slot=input-group-control]:focus-visible]:border-ring',
                'has-[[data-slot=input-group-control]:focus-visible]:ring-[3px]',
                'has-[[data-slot=input-group-control]:focus-visible]:ring-ring/50',
                'has-[[data-slot][aria-invalid=true]]:border-destructive',
                'has-[[data-slot][aria-invalid=true]]:ring-destructive/20',
                'items-center',
                'min-w-0',
                'outline-none',
                'relative',
                'rounded-md',
                'shadow-xs',
                'transition-[color,box-shadow]',
                'w-full',

                className,
            )}
            data-slot="input-group"
            role="group"
            {...props}
        />
    );
}

const inputGroupAddonVariants = cva(
    "text-muted-foreground flex h-auto cursor-text items-center justify-center gap-2 py-1.5 text-sm font-medium select-none [&>svg:not([class*='size-'])]:size-4 [&>kbd]:rounded-[calc(var(--radius)-5px)] group-data-[disabled=true]/input-group:opacity-50",
    {
        defaultVariants: {
            align: 'inline-start',
        },
        variants: {
            align: {
                'block-end':
                    'order-last w-full justify-start px-3 pb-3 [.border-t]:pt-3 group-has-[>input]/input-group:pb-2.5',
                'block-start':
                    'order-first w-full justify-start px-3 pt-3 [.border-b]:pb-3 group-has-[>input]/input-group:pt-2.5',
                'inline-end':
                    'order-last pr-3 has-[>button]:mr-[-0.45rem] has-[>kbd]:mr-[-0.35rem]',
                'inline-start':
                    'order-first pl-3 has-[>button]:ml-[-0.45rem] has-[>kbd]:ml-[-0.35rem]',
            },
        },
    },
);

/**
 * An addon slot inside an {@link InputGroup}.
 *
 * The `align` prop controls placement relative to the input:
 * `'inline-start'` / `'inline-end'` for horizontal positioning,
 * `'block-start'` / `'block-end'` for vertical positioning.
 * Clicking the addon focuses the sibling input.
 *
 * @defaultValue align — `'inline-start'`
 */
function InputGroupAddon({
    align = 'inline-start',
    className,
    ...props
}: React.ComponentProps<'div'> & VariantProps<typeof inputGroupAddonVariants>) {
    return (
        <div
            className={cn(inputGroupAddonVariants({ align }), className)}
            data-align={align}
            data-slot="input-group-addon"
            role="group"
            onClick={(e) => {
                if ((e.target as HTMLElement).closest('button')) {
                    return;
                }
                e.currentTarget.parentElement?.querySelector('input')?.focus();
            }}
            {...props}
        />
    );
}

const inputGroupButtonVariants = cva(
    'text-sm shadow-none flex gap-2 items-center',
    {
        defaultVariants: {
            size: 'xs',
        },
        variants: {
            size: {
                'icon-sm': 'size-8 p-0 has-[>svg]:p-0',
                'icon-xs':
                    'size-6 rounded-[calc(var(--radius)-5px)] p-0 has-[>svg]:p-0',
                sm: 'h-8 px-2.5 gap-1.5 rounded-md has-[>svg]:px-2.5',
                xs: "h-6 gap-1 px-2 rounded-[calc(var(--radius)-5px)] [&>svg:not([class*='size-'])]:size-3.5 has-[>svg]:px-2",
            },
        },
    },
);

/**
 * A compact {@link Button} sized to fit inside an {@link InputGroupAddon}.
 *
 * @defaultValue size — `'xs'`
 * @defaultValue variant — `'ghost'`
 * @defaultValue type — `'button'`
 */
function InputGroupButton({
    className,
    size = 'xs',
    type = 'button',
    variant = 'ghost',
    ...props
}: Omit<React.ComponentProps<typeof Button>, 'size'> &
    VariantProps<typeof inputGroupButtonVariants>) {
    return (
        <Button
            className={cn(inputGroupButtonVariants({ size }), className)}
            data-size={size}
            type={type}
            variant={variant}
            {...props}
        />
    );
}

/**
 * A styled inline text or icon element for use inside an
 * {@link InputGroupAddon}.
 */
function InputGroupText({ className, ...props }: React.ComponentProps<'span'>) {
    return (
        <span
            className={cn(
                "[&_svg:not([class*='size-'])]:size-4",
                '[&_svg]:pointer-events-none',
                'flex',
                'gap-2',
                'items-center',
                'text-muted-foreground',
                'text-sm',

                className,
            )}
            {...props}
        />
    );
}

/**
 * An {@link Input} variant with borders and shadow removed, designed to
 * be used as the control inside an {@link InputGroup}.
 */
function InputGroupInput({ className, ...props }: IInputProps) {
    return (
        <Input
            className={cn(
                'bg-transparent',
                'border-0',
                'dark:bg-transparent',
                'flex-1',
                'focus-visible:ring-0',
                'rounded-none',
                'shadow-none',

                className,
            )}
            data-slot="input-group-control"
            {...props}
        />
    );
}

/**
 * A {@link Textarea} variant with borders and shadow removed, designed
 * to be used as the control inside an {@link InputGroup}.
 */
function InputGroupTextarea({
    className,
    ...props
}: React.ComponentProps<'textarea'>) {
    return (
        <Textarea
            className={cn(
                'bg-transparent',
                'border-0',
                'dark:bg-transparent',
                'flex-1',
                'focus-visible:ring-0',
                'py-3',
                'resize-none',
                'rounded-none',
                'shadow-none',

                className,
            )}
            data-slot="input-group-control"
            {...props}
        />
    );
}

export {
    InputGroup,
    InputGroupAddon,
    InputGroupButton,
    InputGroupText,
    InputGroupInput,
    InputGroupTextarea,
};
