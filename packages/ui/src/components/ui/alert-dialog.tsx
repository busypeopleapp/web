import * as React from 'react';

import { buttonVariants } from '@busypeople/ui/lib/button';
import { cn } from '@busypeople/ui/lib/utils';

import { AlertDialog as AlertDialogPrimitive } from 'radix-ui';

/**
 * Modal dialog that interrupts the user with important content and expects
 * a response. Built on top of the Radix AlertDialog primitive.
 *
 * @example
 * ```tsx
 * <AlertDialog>
 *   <AlertDialogTrigger asChild>
 *     <Button variant="destructive">Delete</Button>
 *   </AlertDialogTrigger>
 *   <AlertDialogContent>
 *     <AlertDialogHeader>
 *       <AlertDialogTitle>Are you sure?</AlertDialogTitle>
 *       <AlertDialogDescription>This cannot be undone.</AlertDialogDescription>
 *     </AlertDialogHeader>
 *     <AlertDialogFooter>
 *       <AlertDialogCancel>Cancel</AlertDialogCancel>
 *       <AlertDialogAction>Continue</AlertDialogAction>
 *     </AlertDialogFooter>
 *   </AlertDialogContent>
 * </AlertDialog>
 * ```
 */
function AlertDialog({
    ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.Root>) {
    return <AlertDialogPrimitive.Root data-slot="alert-dialog" {...props} />;
}

/** Button that opens the {@link AlertDialog}. */
function AlertDialogTrigger({
    ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.Trigger>) {
    return (
        <AlertDialogPrimitive.Trigger
            data-slot="alert-dialog-trigger"
            {...props}
        />
    );
}

/** Portal that renders alert dialog content outside the DOM hierarchy. */
function AlertDialogPortal({
    ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.Portal>) {
    return (
        <AlertDialogPrimitive.Portal
            data-slot="alert-dialog-portal"
            {...props}
        />
    );
}

/** Semi-transparent backdrop rendered behind the alert dialog content. */
function AlertDialogOverlay({
    className,
    ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.Overlay>) {
    return (
        <AlertDialogPrimitive.Overlay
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
            data-slot="alert-dialog-overlay"
            {...props}
        />
    );
}

/**
 * Centered dialog body. Automatically renders an {@link AlertDialogPortal}
 * and {@link AlertDialogOverlay}.
 */
function AlertDialogContent({
    className,
    ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.Content>) {
    return (
        <AlertDialogPortal>
            <AlertDialogOverlay />
            <AlertDialogPrimitive.Content
                className={cn(
                    'bg-background',
                    'border',
                    'data-[state=closed]:animate-out',
                    'data-[state=closed]:fade-out-0',
                    'data-[state=closed]:slide-out-to-left-1/2',
                    'data-[state=closed]:slide-out-to-top-[48%]',
                    'data-[state=closed]:zoom-out-95',
                    'data-[state=open]:animate-in',
                    'data-[state=open]:fade-in-0',
                    'data-[state=open]:slide-in-from-left-1/2',
                    'data-[state=open]:slide-in-from-top-[48%]',
                    'data-[state=open]:zoom-in-95',
                    'duration-200',
                    'fixed',
                    'gap-4',
                    'grid',
                    'left-[50%]',
                    'max-w-[calc(100%-2rem)]',
                    'p-6',
                    'rounded-lg',
                    'shadow-lg',
                    'sm:max-w-lg',
                    'top-[50%]',
                    'translate-x-[-50%]',
                    'translate-y-[-50%]',
                    'w-full',
                    'z-50',

                    className,
                )}
                data-slot="alert-dialog-content"
                {...props}
            />
        </AlertDialogPortal>
    );
}

/** Header section of the alert dialog. */
function AlertDialogHeader({
    className,
    ...props
}: React.ComponentProps<'div'>) {
    return (
        <div
            className={cn(
                'flex',
                'flex-col',
                'gap-2',
                'sm:text-left',
                'text-center',

                className,
            )}
            data-slot="alert-dialog-header"
            {...props}
        />
    );
}

/** Footer section of the alert dialog, typically containing action buttons. */
function AlertDialogFooter({
    className,
    ...props
}: React.ComponentProps<'div'>) {
    return (
        <div
            className={cn(
                'flex',
                'flex-col-reverse',
                'gap-2',
                'sm:flex-row',
                'sm:justify-end',

                className,
            )}
            data-slot="alert-dialog-footer"
            {...props}
        />
    );
}

/** Accessible title rendered inside the {@link AlertDialogHeader}. */
function AlertDialogTitle({
    className,
    ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.Title>) {
    return (
        <AlertDialogPrimitive.Title
            className={cn('font-semibold', 'text-lg', className)}
            data-slot="alert-dialog-title"
            {...props}
        />
    );
}

/** Secondary descriptive text rendered inside the {@link AlertDialogHeader}. */
function AlertDialogDescription({
    className,
    ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.Description>) {
    return (
        <AlertDialogPrimitive.Description
            className={cn('text-muted-foreground', 'text-sm', className)}
            data-slot="alert-dialog-description"
            {...props}
        />
    );
}

/** Confirmation button that resolves the alert dialog. */
function AlertDialogAction({
    className,
    ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.Action>) {
    return (
        <AlertDialogPrimitive.Action
            className={cn(buttonVariants(), className)}
            {...props}
        />
    );
}

/** Cancellation button that dismisses the alert dialog. */
function AlertDialogCancel({
    className,
    ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.Cancel>) {
    return (
        <AlertDialogPrimitive.Cancel
            className={cn(buttonVariants({ variant: 'outline' }), className)}
            {...props}
        />
    );
}

export {
    AlertDialog,
    AlertDialogTrigger,
    AlertDialogContent,
    AlertDialogHeader,
    AlertDialogFooter,
    AlertDialogTitle,
    AlertDialogDescription,
    AlertDialogAction,
    AlertDialogCancel,
};
