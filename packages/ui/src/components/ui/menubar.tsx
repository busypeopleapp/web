import * as React from 'react';

import { cn } from '@busypeople/ui/lib/utils';

import { CheckIcon, ChevronRightIcon, CircleIcon } from 'lucide-react';
import { Menubar as MenubarPrimitive } from 'radix-ui';

function Menubar({
    className,
    ...props
}: React.ComponentProps<typeof MenubarPrimitive.Root>) {
    return (
        <MenubarPrimitive.Root
            className={cn(
                'bg-background',
                'border',
                'flex',
                'gap-1',
                'h-9',
                'items-center',
                'p-1',
                'rounded-md',
                'shadow-xs',

                className,
            )}
            data-slot="menubar"
            {...props}
        />
    );
}

function MenubarMenu({
    ...props
}: React.ComponentProps<typeof MenubarPrimitive.Menu>) {
    return <MenubarPrimitive.Menu data-slot="menubar-menu" {...props} />;
}

function MenubarGroup({
    ...props
}: React.ComponentProps<typeof MenubarPrimitive.Group>) {
    return <MenubarPrimitive.Group data-slot="menubar-group" {...props} />;
}

function MenubarPortal({
    ...props
}: React.ComponentProps<typeof MenubarPrimitive.Portal>) {
    return <MenubarPrimitive.Portal data-slot="menubar-portal" {...props} />;
}

function MenubarRadioGroup({
    ...props
}: React.ComponentProps<typeof MenubarPrimitive.RadioGroup>) {
    return (
        <MenubarPrimitive.RadioGroup
            data-slot="menubar-radio-group"
            {...props}
        />
    );
}

function MenubarTrigger({
    className,
    ...props
}: React.ComponentProps<typeof MenubarPrimitive.Trigger>) {
    return (
        <MenubarPrimitive.Trigger
            className={cn(
                'data-[state=open]:bg-accent',
                'data-[state=open]:text-accent-foreground',
                'flex',
                'focus:bg-accent',
                'focus:text-accent-foreground',
                'font-medium',
                'items-center',
                'outline-hidden',
                'px-2',
                'py-1',
                'rounded-sm',
                'select-none',
                'text-sm',

                className,
            )}
            data-slot="menubar-trigger"
            {...props}
        />
    );
}

function MenubarContent({
    align = 'start',
    alignOffset = -4,
    className,
    sideOffset = 8,
    ...props
}: React.ComponentProps<typeof MenubarPrimitive.Content>) {
    return (
        <MenubarPortal>
            <MenubarPrimitive.Content
                align={align}
                alignOffset={alignOffset}
                className={cn(
                    'bg-popover',
                    'border',
                    'data-[side=bottom]:slide-in-from-top-2',
                    'data-[side=left]:slide-in-from-right-2',
                    'data-[side=right]:slide-in-from-left-2',
                    'data-[side=top]:slide-in-from-bottom-2',
                    'data-[state=closed]:fade-out-0',
                    'data-[state=closed]:zoom-out-95',
                    'data-[state=open]:animate-in',
                    'data-[state=open]:fade-in-0',
                    'data-[state=open]:zoom-in-95',
                    'min-w-48',
                    'origin-(--radix-menubar-content-transform-origin)',
                    'overflow-hidden',
                    'p-1',
                    'rounded-md',
                    'shadow-md',
                    'text-popover-foreground',
                    'z-50',

                    className,
                )}
                data-slot="menubar-content"
                sideOffset={sideOffset}
                {...props}
            />
        </MenubarPortal>
    );
}

function MenubarItem({
    className,
    inset,
    variant = 'default',
    ...props
}: React.ComponentProps<typeof MenubarPrimitive.Item> & {
    inset?: boolean;
    variant?: 'default' | 'destructive';
}) {
    return (
        <MenubarPrimitive.Item
            className={cn(
                "[&_svg:not([class*='size-'])]:size-4",
                "[&_svg:not([class*='text-'])]:text-muted-foreground",
                '[&_svg]:pointer-events-none',
                '[&_svg]:shrink-0',
                'cursor-default',
                'dark:data-[variant=destructive]:focus:bg-destructive/20',
                'data-[variant=destructive]:*:[svg]:text-destructive!',
                'data-[variant=destructive]:focus:bg-destructive/10',
                'data-[variant=destructive]:focus:text-destructive',
                'data-[variant=destructive]:text-destructive',
                'data-disabled:opacity-50',
                'data-disabled:pointer-events-none',
                'data-inset:pl-8',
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

                className,
            )}
            data-inset={inset}
            data-slot="menubar-item"
            data-variant={variant}
            {...props}
        />
    );
}

function MenubarCheckboxItem({
    checked,
    children,
    className,
    ...props
}: React.ComponentProps<typeof MenubarPrimitive.CheckboxItem>) {
    return (
        <MenubarPrimitive.CheckboxItem
            checked={checked}
            className={cn(
                "[&_svg:not([class*='size-'])]:size-4",
                '[&_svg]:pointer-events-none',
                '[&_svg]:shrink-0',
                'cursor-default',
                'data-disabled:opacity-50',
                'data-disabled:pointer-events-none',
                'flex',
                'focus:bg-accent',
                'focus:text-accent-foreground',
                'gap-2',
                'items-center',
                'outline-hidden',
                'pl-8',
                'pr-2',
                'py-1.5',
                'relative',
                'rounded-xs',
                'select-none',
                'text-sm',

                className,
            )}
            data-slot="menubar-checkbox-item"
            {...props}
        >
            <span
                className={cn(
                    'absolute',
                    'flex',
                    'items-center',
                    'justify-center',
                    'left-2',
                    'pointer-events-none',
                    'size-3.5',
                )}
            >
                <MenubarPrimitive.ItemIndicator>
                    <CheckIcon className="size-4" />
                </MenubarPrimitive.ItemIndicator>
            </span>
            {children}
        </MenubarPrimitive.CheckboxItem>
    );
}

function MenubarRadioItem({
    children,
    className,
    ...props
}: React.ComponentProps<typeof MenubarPrimitive.RadioItem>) {
    return (
        <MenubarPrimitive.RadioItem
            className={cn(
                "[&_svg:not([class*='size-'])]:size-4",
                '[&_svg]:pointer-events-none',
                '[&_svg]:shrink-0',
                'cursor-default',
                'data-disabled:opacity-50',
                'data-disabled:pointer-events-none',
                'flex',
                'focus:bg-accent',
                'focus:text-accent-foreground',
                'gap-2',
                'items-center',
                'outline-hidden',
                'pl-8',
                'pr-2',
                'py-1.5',
                'relative',
                'rounded-xs',
                'select-none',
                'text-sm',

                className,
            )}
            data-slot="menubar-radio-item"
            {...props}
        >
            <span
                className={cn(
                    'absolute',
                    'flex',
                    'items-center',
                    'justify-center',
                    'left-2',
                    'pointer-events-none',
                    'size-3.5',
                )}
            >
                <MenubarPrimitive.ItemIndicator>
                    <CircleIcon className={cn('size-2', 'fill-current')} />
                </MenubarPrimitive.ItemIndicator>
            </span>
            {children}
        </MenubarPrimitive.RadioItem>
    );
}

function MenubarLabel({
    className,
    inset,
    ...props
}: React.ComponentProps<typeof MenubarPrimitive.Label> & {
    inset?: boolean;
}) {
    return (
        <MenubarPrimitive.Label
            className={cn(
                'data-inset:pl-8',
                'font-medium',
                'px-2',
                'py-1.5',
                'text-sm',

                className,
            )}
            data-inset={inset}
            data-slot="menubar-label"
            {...props}
        />
    );
}

function MenubarSeparator({
    className,
    ...props
}: React.ComponentProps<typeof MenubarPrimitive.Separator>) {
    return (
        <MenubarPrimitive.Separator
            className={cn(
                '-mx-1',
                'bg-border',
                'h-px',
                'my-1',

                className,
            )}
            data-slot="menubar-separator"
            {...props}
        />
    );
}

function MenubarShortcut({
    className,
    ...props
}: React.ComponentProps<'span'>) {
    return (
        <span
            className={cn(
                'ml-auto',
                'text-muted-foreground',
                'text-xs',
                'tracking-widest',

                className,
            )}
            data-slot="menubar-shortcut"
            {...props}
        />
    );
}

function MenubarSub({
    ...props
}: React.ComponentProps<typeof MenubarPrimitive.Sub>) {
    return <MenubarPrimitive.Sub data-slot="menubar-sub" {...props} />;
}

function MenubarSubTrigger({
    children,
    className,
    inset,
    ...props
}: React.ComponentProps<typeof MenubarPrimitive.SubTrigger> & {
    inset?: boolean;
}) {
    return (
        <MenubarPrimitive.SubTrigger
            className={cn(
                'cursor-default',
                'data-[state=open]:bg-accent',
                'data-[state=open]:text-accent-foreground',
                'data-inset:pl-8',
                'flex',
                'focus:bg-accent',
                'focus:text-accent-foreground',
                'items-center',
                'outline-none',
                'px-2',
                'py-1.5',
                'rounded-sm',
                'select-none',
                'text-sm',

                className,
            )}
            data-inset={inset}
            data-slot="menubar-sub-trigger"
            {...props}
        >
            {children}
            <ChevronRightIcon className={cn('ml-auto', 'h-4', 'w-4')} />
        </MenubarPrimitive.SubTrigger>
    );
}

function MenubarSubContent({
    className,
    ...props
}: React.ComponentProps<typeof MenubarPrimitive.SubContent>) {
    return (
        <MenubarPrimitive.SubContent
            className={cn(
                'bg-popover',
                'border',
                'data-[side=bottom]:slide-in-from-top-2',
                'data-[side=left]:slide-in-from-right-2',
                'data-[side=right]:slide-in-from-left-2',
                'data-[side=top]:slide-in-from-bottom-2',
                'data-[state=closed]:animate-out',
                'data-[state=closed]:fade-out-0',
                'data-[state=closed]:zoom-out-95',
                'data-[state=open]:animate-in',
                'data-[state=open]:fade-in-0',
                'data-[state=open]:zoom-in-95',
                'min-w-32',
                'origin-(--radix-menubar-content-transform-origin)',
                'overflow-hidden',
                'p-1',
                'rounded-md',
                'shadow-lg',
                'text-popover-foreground',
                'z-50',

                className,
            )}
            data-slot="menubar-sub-content"
            {...props}
        />
    );
}

export {
    Menubar,
    MenubarMenu,
    MenubarTrigger,
    MenubarContent,
    MenubarGroup,
    MenubarSeparator,
    MenubarLabel,
    MenubarItem,
    MenubarShortcut,
    MenubarCheckboxItem,
    MenubarRadioGroup,
    MenubarRadioItem,
    MenubarSub,
    MenubarSubTrigger,
    MenubarSubContent,
};
