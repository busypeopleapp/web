import * as React from 'react';

import useI18N from '@busypeople/ui/hooks/i18n/use';
import type { ICalendarItemAction } from '@busypeople/ui/lib/calendar-items';
import { cn } from '@busypeople/ui/lib/utils';

import { MoreHorizontal } from 'lucide-react';
import { ContextMenu, DropdownMenu } from 'radix-ui';

const contentClass = cn(
    'bg-popover',
    'border',
    'data-[state=closed]:fade-out-0',
    'data-[state=closed]:zoom-out-95',
    'data-[state=open]:animate-in',
    'data-[state=open]:fade-in-0',
    'data-[state=open]:zoom-in-95',
    'min-w-40',
    'overflow-hidden',
    'p-1',
    'rounded-md',
    'shadow-md',
    'text-popover-foreground',
    'z-50',
);

/**
 * Runs an action once the menu is closed: what it opens (a popover, a
 * dialog) would otherwise take the menu's closing as a click outside.
 */
const later = (action: () => void) => requestAnimationFrame(() => action());

const itemClass = (destructive?: boolean) =>
    cn(
        'cursor-default',
        'data-highlighted:bg-accent',
        'data-highlighted:text-accent-foreground',
        'outline-none',
        'px-2',
        'py-1.5',
        'rounded-sm',
        'select-none',
        'text-sm',

        destructive && 'text-destructive',
    );

/**
 * An item's actions on a right click (See, Edit, Delete…). Without
 * actions, the child as is.
 */
export function CalendarItemMenu({
    actions,
    children,
}: {
    actions?: ICalendarItemAction[];
    /** One element, receiving the right click. */
    children: React.ReactElement;
}) {
    // The element right-clicked, given to the action chosen.
    const target = React.useRef<HTMLElement | null>(null);
    if (!actions?.length) return children;
    return (
        <ContextMenu.Root>
            <ContextMenu.Trigger
                asChild
                onContextMenu={(e) => {
                    target.current = e.currentTarget as HTMLElement;
                }}
            >
                {children}
            </ContextMenu.Trigger>
            <ContextMenu.Portal>
                <ContextMenu.Content
                    className={contentClass}
                    data-slot="calendar-item-menu"
                    // What the action opens (a popover) keeps the focus.
                    onCloseAutoFocus={(e) => e.preventDefault()}
                >
                    {actions.map((action) => (
                        <ContextMenu.Item
                            className={itemClass(action.destructive)}
                            key={action.label}
                            onSelect={() => {
                                const anchor = target.current;
                                if (anchor)
                                    later(() => action.onSelect(anchor));
                            }}
                        >
                            {action.label}
                        </ContextMenu.Item>
                    ))}
                </ContextMenu.Content>
            </ContextMenu.Portal>
        </ContextMenu.Root>
    );
}

/** The same actions behind a "⋯" button, shown on the item's hover. */
export function CalendarItemMore({
    actions,
    className,
}: {
    actions?: ICalendarItemAction[];
    className?: string;
}) {
    const { __ } = useI18N();
    const button = React.useRef<HTMLButtonElement>(null);
    // The item it belongs to, given to the action chosen.
    const item = () =>
        button.current?.closest<HTMLElement>('[data-slot="calendar-item"]') ??
        button.current;
    if (!actions?.length) return null;
    return (
        <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
                <button
                    aria-label={__('Actions')}
                    className={cn(
                        'bg-background/80',
                        'data-[state=open]:opacity-100',
                        'flex',
                        'focus-visible:opacity-100',
                        'group-hover:opacity-100',
                        'items-center',
                        'justify-center',
                        'opacity-0',
                        'rounded-sm',
                        'size-5',

                        className,
                    )}
                    data-slot="calendar-item-more"
                    ref={button}
                    type="button"
                    onClick={(e) => e.stopPropagation()}
                    onPointerDown={(e) => e.stopPropagation()}
                >
                    <MoreHorizontal className={cn('size-3.5')} />
                </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
                <DropdownMenu.Content
                    align="end"
                    className={contentClass}
                    data-slot="calendar-item-menu"
                    sideOffset={4}
                    onCloseAutoFocus={(e) => e.preventDefault()}
                >
                    {actions.map((action) => (
                        <DropdownMenu.Item
                            className={itemClass(action.destructive)}
                            key={action.label}
                            onSelect={() => {
                                const anchor = item();
                                if (anchor)
                                    later(() => action.onSelect(anchor));
                            }}
                        >
                            {action.label}
                        </DropdownMenu.Item>
                    ))}
                </DropdownMenu.Content>
            </DropdownMenu.Portal>
        </DropdownMenu.Root>
    );
}
