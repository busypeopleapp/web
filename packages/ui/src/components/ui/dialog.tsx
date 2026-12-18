import * as React from 'react';

import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { XIcon } from 'lucide-react';
import { Dialog as DialogPrimitive } from 'radix-ui';

/**
 * A modal window for a short task (a form, a choice), closed with Escape,
 * a click outside or its close button. For a confirmation, use
 * `AlertDialog`.
 *
 * @example
 * ```tsx
 * <Dialog open={open} onOpenChange={setOpen}>
 *   <DialogContent>
 *     <DialogHeader>
 *       <DialogTitle>Title</DialogTitle>
 *       <DialogDescription>What it is for.</DialogDescription>
 *     </DialogHeader>
 *     …
 *     <DialogFooter>…</DialogFooter>
 *   </DialogContent>
 * </Dialog>
 * ```
 */
function Dialog({
    ...props
}: React.ComponentProps<typeof DialogPrimitive.Root>) {
    return <DialogPrimitive.Root data-slot="dialog" {...props} />;
}

/** Button that opens the {@link Dialog}. */
function DialogTrigger({
    ...props
}: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
    return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />;
}

/** Button that closes the {@link Dialog}. */
function DialogClose({
    ...props
}: React.ComponentProps<typeof DialogPrimitive.Close>) {
    return <DialogPrimitive.Close data-slot="dialog-close" {...props} />;
}

/** The window, over a dimmed page, with a close button in its corner. */
function DialogContent({
    children,
    className,
    ...props
}: React.ComponentProps<typeof DialogPrimitive.Content>) {
    const { __ } = useI18N();
    return (
        <DialogPrimitive.Portal data-slot="dialog-portal">
            <DialogPrimitive.Overlay
                className={cn(
                    'bg-black/50',
                    'data-[state=closed]:animate-out',
                    'data-[state=closed]:fade-out-0',
                    'data-[state=open]:animate-in',
                    'data-[state=open]:fade-in-0',
                    'fixed',
                    'inset-0',
                    'z-50',
                )}
                data-slot="dialog-overlay"
            />
            <DialogPrimitive.Content
                className={cn(
                    'bg-background',
                    'border',
                    'data-[state=closed]:animate-out',
                    'data-[state=closed]:fade-out-0',
                    'data-[state=closed]:zoom-out-95',
                    'data-[state=open]:animate-in',
                    'data-[state=open]:fade-in-0',
                    'data-[state=open]:zoom-in-95',
                    'duration-200',
                    'fixed',
                    'gap-4',
                    'grid',
                    // One column, never wider than the dialog: a wide child
                    // (a row of fields) wraps instead of pushing it out.
                    'grid-cols-[minmax(0,1fr)]',
                    'left-[50%]',
                    'max-h-[calc(100%-2rem)]',
                    'max-w-[calc(100%-2rem)]',
                    'overflow-y-auto',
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
                data-slot="dialog-content"
                {...props}
            >
                {children}
                <DialogPrimitive.Close
                    className={cn(
                        'absolute',
                        'cursor-pointer',
                        'focus-visible:outline-none',
                        'focus-visible:ring-2',
                        'focus-visible:ring-ring',
                        'hover:opacity-100',
                        'opacity-70',
                        'right-4',
                        'rounded-xs',
                        'top-4',
                        'transition-opacity',
                    )}
                >
                    <XIcon className={cn('size-4')} />
                    <span className={cn('sr-only')}>{__('Close')}</span>
                </DialogPrimitive.Close>
            </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
    );
}

/** Title and description at the top of a {@link DialogContent}. */
function DialogHeader({ className, ...props }: React.ComponentProps<'div'>) {
    return (
        <div
            className={cn(
                'flex',
                'flex-col',
                'gap-2',
                'pr-6',
                'sm:text-left',
                'text-center',

                className,
            )}
            data-slot="dialog-header"
            {...props}
        />
    );
}

/** Actions at the bottom of a {@link DialogContent}, right-aligned. */
function DialogFooter({ className, ...props }: React.ComponentProps<'div'>) {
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
            data-slot="dialog-footer"
            {...props}
        />
    );
}

/** The dialog's title, read out when it opens. */
function DialogTitle({
    className,
    ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) {
    return (
        <DialogPrimitive.Title
            className={cn(
                'font-semibold',
                'leading-none',
                'text-lg',
                className,
            )}
            data-slot="dialog-title"
            {...props}
        />
    );
}

/** What the dialog is for, under its title. */
function DialogDescription({
    className,
    ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
    return (
        <DialogPrimitive.Description
            className={cn('text-muted-foreground', 'text-sm', className)}
            data-slot="dialog-description"
            {...props}
        />
    );
}

export {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
};
