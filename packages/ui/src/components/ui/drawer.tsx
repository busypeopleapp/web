import * as React from 'react';

import { cn } from '@busypeople/ui/lib/utils';

import { Drawer as DrawerPrimitive } from 'vaul';

/**
 * Root wrapper around the Vaul drawer primitive.
 * Manages open/close state and provides context to child components.
 *
 * @example
 * ```tsx
 * <Drawer>
 *   <DrawerTrigger>Open</DrawerTrigger>
 *   <DrawerContent>
 *     <DrawerHeader>
 *       <DrawerTitle>Title</DrawerTitle>
 *       <DrawerDescription>Description</DrawerDescription>
 *     </DrawerHeader>
 *   </DrawerContent>
 * </Drawer>
 * ```
 */
function Drawer({
    ...props
}: React.ComponentProps<typeof DrawerPrimitive.Root>) {
    return <DrawerPrimitive.Root data-slot="drawer" {...props} />;
}

/** Button that toggles the {@link Drawer} open. */
function DrawerTrigger({
    ...props
}: React.ComponentProps<typeof DrawerPrimitive.Trigger>) {
    return <DrawerPrimitive.Trigger data-slot="drawer-trigger" {...props} />;
}

/** Portal that renders drawer content outside the DOM hierarchy. */
function DrawerPortal({
    ...props
}: React.ComponentProps<typeof DrawerPrimitive.Portal>) {
    return <DrawerPrimitive.Portal data-slot="drawer-portal" {...props} />;
}

/** Button that closes the {@link Drawer}. */
function DrawerClose({
    ...props
}: React.ComponentProps<typeof DrawerPrimitive.Close>) {
    return <DrawerPrimitive.Close data-slot="drawer-close" {...props} />;
}

/** Semi-transparent backdrop rendered behind the drawer content. */
function DrawerOverlay({
    className,
    ...props
}: React.ComponentProps<typeof DrawerPrimitive.Overlay>) {
    return (
        <DrawerPrimitive.Overlay
            className={cn(
                'bg-black/50',
                'data-[state=closed]:animate-out',
                'data-[state=closed]:fade-out-0',
                'data-[state=open]:animate-in',
                'data-[state=open]:fade-in-0',
                'fixed',
                'inset-0',
                'z-50',

                className,
            )}
            data-slot="drawer-overlay"
            {...props}
        />
    );
}

/**
 * Sliding panel that contains the drawer body.
 * Automatically renders a {@link DrawerPortal} and {@link DrawerOverlay}.
 * Supports bottom, top, left, and right directions via the parent {@link Drawer}'s `direction` prop.
 * A drag handle is shown automatically for the bottom direction.
 */
function DrawerContent({
    children,
    className,
    ...props
}: React.ComponentProps<typeof DrawerPrimitive.Content>) {
    return (
        <DrawerPortal data-slot="drawer-portal">
            <DrawerOverlay />
            <DrawerPrimitive.Content
                className={cn(
                    'bg-background',
                    'data-[vaul-drawer-direction=bottom]:border-t',
                    'data-[vaul-drawer-direction=bottom]:bottom-0',
                    'data-[vaul-drawer-direction=bottom]:inset-x-0',
                    'data-[vaul-drawer-direction=bottom]:max-h-[80vh]',
                    'data-[vaul-drawer-direction=bottom]:mt-24',
                    'data-[vaul-drawer-direction=bottom]:rounded-t-lg',
                    'data-[vaul-drawer-direction=left]:border-r',
                    'data-[vaul-drawer-direction=left]:inset-y-0',
                    'data-[vaul-drawer-direction=left]:left-0',
                    'data-[vaul-drawer-direction=left]:sm:max-w-sm',
                    'data-[vaul-drawer-direction=left]:w-3/4',
                    'data-[vaul-drawer-direction=right]:border-l',
                    'data-[vaul-drawer-direction=right]:inset-y-0',
                    'data-[vaul-drawer-direction=right]:right-0',
                    'data-[vaul-drawer-direction=right]:sm:max-w-sm',
                    'data-[vaul-drawer-direction=right]:w-3/4',
                    'data-[vaul-drawer-direction=top]:border-b',
                    'data-[vaul-drawer-direction=top]:inset-x-0',
                    'data-[vaul-drawer-direction=top]:max-h-[80vh]',
                    'data-[vaul-drawer-direction=top]:mb-24',
                    'data-[vaul-drawer-direction=top]:rounded-b-lg',
                    'data-[vaul-drawer-direction=top]:top-0',
                    'fixed',
                    'flex',
                    'flex-col',
                    'group/drawer-content',
                    'h-auto',
                    'z-50',

                    className,
                )}
                data-slot="drawer-content"
                {...props}
            >
                <div
                    className={cn(
                        'bg-muted',
                        'group-data-[vaul-drawer-direction=bottom]/drawer-content:block',
                        'h-2',
                        'hidden',
                        'mt-4',
                        'mx-auto',
                        'rounded-full',
                        'shrink-0',
                        'w-25',
                    )}
                />
                {children}
            </DrawerPrimitive.Content>
        </DrawerPortal>
    );
}

/** Header section of the drawer, typically containing a {@link DrawerTitle} and {@link DrawerDescription}. */
function DrawerHeader({ className, ...props }: React.ComponentProps<'div'>) {
    return (
        <div
            className={cn(
                'flex',
                'flex-col',
                'gap-0.5',
                'group-data-[vaul-drawer-direction=bottom]/drawer-content:text-center',
                'group-data-[vaul-drawer-direction=top]/drawer-content:text-center',
                'md:gap-1.5',
                'md:text-left',
                'p-4',

                className,
            )}
            data-slot="drawer-header"
            {...props}
        />
    );
}

/** Footer section of the drawer, pushed to the bottom via `mt-auto`. */
function DrawerFooter({ className, ...props }: React.ComponentProps<'div'>) {
    return (
        <div
            className={cn(
                'flex',
                'flex-col',
                'gap-2',
                'mt-auto',
                'p-4',

                className,
            )}
            data-slot="drawer-footer"
            {...props}
        />
    );
}

/** Accessible title rendered inside the {@link DrawerHeader}. */
function DrawerTitle({
    className,
    ...props
}: React.ComponentProps<typeof DrawerPrimitive.Title>) {
    return (
        <DrawerPrimitive.Title
            className={cn('font-semibold text-foreground', className)}
            data-slot="drawer-title"
            {...props}
        />
    );
}

/** Secondary descriptive text rendered inside the {@link DrawerHeader}. */
function DrawerDescription({
    className,
    ...props
}: React.ComponentProps<typeof DrawerPrimitive.Description>) {
    return (
        <DrawerPrimitive.Description
            className={cn('text-sm text-muted-foreground', className)}
            data-slot="drawer-description"
            {...props}
        />
    );
}

export {
    Drawer,
    DrawerTrigger,
    DrawerClose,
    DrawerContent,
    DrawerHeader,
    DrawerFooter,
    DrawerTitle,
    DrawerDescription,
};
