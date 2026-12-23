import * as React from 'react';

import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { XIcon } from 'lucide-react';
import { Dialog as SheetPrimitive } from 'radix-ui';

/**
 * Root wrapper around the Radix dialog primitive, styled as a sliding panel.
 * Manages open/close state and provides context to child components.
 *
 * @example
 * ```tsx
 * <Sheet>
 *   <SheetTrigger>Open</SheetTrigger>
 *   <SheetContent>
 *     <SheetHeader>
 *       <SheetTitle>Title</SheetTitle>
 *       <SheetDescription>Description</SheetDescription>
 *     </SheetHeader>
 *   </SheetContent>
 * </Sheet>
 * ```
 */
function Sheet({ ...props }: React.ComponentProps<typeof SheetPrimitive.Root>) {
    return <SheetPrimitive.Root data-slot="sheet" {...props} />;
}

/** Button that toggles the {@link Sheet} open. */
function SheetTrigger({
    ...props
}: React.ComponentProps<typeof SheetPrimitive.Trigger>) {
    return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />;
}

/** Button that closes the {@link Sheet}. */
function SheetClose({
    ...props
}: React.ComponentProps<typeof SheetPrimitive.Close>) {
    return <SheetPrimitive.Close data-slot="sheet-close" {...props} />;
}

/** Portal that renders sheet content outside the DOM hierarchy. */
function SheetPortal({
    ...props
}: React.ComponentProps<typeof SheetPrimitive.Portal>) {
    return <SheetPrimitive.Portal data-slot="sheet-portal" {...props} />;
}

/** Semi-transparent backdrop rendered behind the sheet content. */
function SheetOverlay({
    className,
    ...props
}: React.ComponentProps<typeof SheetPrimitive.Overlay>) {
    return (
        <SheetPrimitive.Overlay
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
            data-slot="sheet-overlay"
            {...props}
        />
    );
}

/**
 * Sliding panel that contains the sheet body.
 * Automatically renders a {@link SheetPortal} and {@link SheetOverlay}.
 * Supports `"right"` (default), `"left"`, `"top"`, and `"bottom"` sides.
 * Includes a close button by default that can be hidden with `showCloseButton={false}`.
 */
function SheetContent({
    children,
    className,
    showCloseButton = true,
    side = 'right',
    ...props
}: React.ComponentProps<typeof SheetPrimitive.Content> & {
    side?: 'top' | 'right' | 'bottom' | 'left';
    showCloseButton?: boolean;
}) {
    const { __ } = useI18N();
    return (
        <SheetPortal>
            <SheetOverlay />
            <SheetPrimitive.Content
                className={cn(
                    'bg-background',
                    'data-[state=closed]:animate-out',
                    'data-[state=closed]:duration-300',
                    'data-[state=open]:animate-in',
                    'data-[state=open]:duration-500',
                    'ease-in-out',
                    'fixed',
                    'flex',
                    'flex-col',
                    'gap-4',
                    'shadow-lg',
                    'transition',
                    'z-50',

                    side === 'right' &&
                        cn(
                            'border-l',
                            'data-[state=closed]:slide-out-to-right',
                            'data-[state=open]:slide-in-from-right',
                            'h-full',
                            'inset-y-0',
                            'right-0',
                            'sm:max-w-sm',
                            'w-3/4',
                        ),
                    side === 'left' &&
                        cn(
                            'border-r',
                            'data-[state=closed]:slide-out-to-left',
                            'data-[state=open]:slide-in-from-left',
                            'h-full',
                            'inset-y-0',
                            'left-0',
                            'sm:max-w-sm',
                            'w-3/4',
                        ),
                    side === 'top' &&
                        cn(
                            'border-b',
                            'data-[state=closed]:slide-out-to-top',
                            'data-[state=open]:slide-in-from-top',
                            'h-auto',
                            'inset-x-0',
                            'top-0',
                        ),
                    side === 'bottom' &&
                        cn(
                            'border-t',
                            'bottom-0',
                            'data-[state=closed]:slide-out-to-bottom',
                            'data-[state=open]:slide-in-from-bottom',
                            'h-auto',
                            'inset-x-0',
                        ),
                    className,
                )}
                data-slot="sheet-content"
                {...props}
            >
                {children}
                {showCloseButton && (
                    <SheetPrimitive.Close
                        className={cn(
                            'absolute',
                            'data-[state=open]:bg-secondary',
                            'disabled:pointer-events-none',
                            'focus:outline-hidden',
                            'focus:ring-2',
                            'focus:ring-offset-2',
                            'focus:ring-ring',
                            'hover:opacity-100',
                            'opacity-70',
                            'right-4',
                            'ring-offset-background',
                            'rounded-xs',
                            'top-4',
                            'transition-opacity',
                        )}
                    >
                        <XIcon className="size-4" />
                        <span className={cn('sr-only')}>{__('Close')}</span>
                    </SheetPrimitive.Close>
                )}
            </SheetPrimitive.Content>
        </SheetPortal>
    );
}

/** Header section of the sheet, typically containing a {@link SheetTitle} and {@link SheetDescription}. */
function SheetHeader({ className, ...props }: React.ComponentProps<'div'>) {
    return (
        <div
            className={cn(
                'flex',
                'flex-col',
                'gap-1.5',
                'p-4',

                className,
            )}
            data-slot="sheet-header"
            {...props}
        />
    );
}

/** Footer section of the sheet, pushed to the bottom via `mt-auto`. */
function SheetFooter({ className, ...props }: React.ComponentProps<'div'>) {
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
            data-slot="sheet-footer"
            {...props}
        />
    );
}

/** Accessible title rendered inside the {@link SheetHeader}. */
function SheetTitle({
    className,
    ...props
}: React.ComponentProps<typeof SheetPrimitive.Title>) {
    return (
        <SheetPrimitive.Title
            className={cn('font-semibold text-foreground', className)}
            data-slot="sheet-title"
            {...props}
        />
    );
}

/** Secondary descriptive text rendered inside the {@link SheetHeader}. */
function SheetDescription({
    className,
    ...props
}: React.ComponentProps<typeof SheetPrimitive.Description>) {
    return (
        <SheetPrimitive.Description
            className={cn('text-sm text-muted-foreground', className)}
            data-slot="sheet-description"
            {...props}
        />
    );
}

export {
    Sheet,
    SheetTrigger,
    SheetClose,
    SheetContent,
    SheetHeader,
    SheetFooter,
    SheetTitle,
    SheetDescription,
};
