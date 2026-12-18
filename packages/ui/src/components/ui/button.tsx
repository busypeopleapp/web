import * as React from 'react';

import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from '@busypeople/ui/components/alert-dialog';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { buttonVariants } from '@busypeople/ui/lib/button';
import { cn } from '@busypeople/ui/lib/utils';

import { type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';

type ButtonVariants = VariantProps<typeof buttonVariants>;

interface IConfirmOnClick {
    /**
     * Body text shown in the confirmation dialog.
     *
     * @defaultValue 'This action cannot be undone.'
     */
    message?: string;
    /**
     * Title shown in the confirmation dialog.
     *
     * @defaultValue 'Are you sure?'
     */
    title?: string;
}

interface IButtonProps extends React.ComponentProps<'button'>, ButtonVariants {
    /**
     * When true, the button delegates rendering to its child element via Radix Slot,
     * merging props and behavior onto the child.
     *
     * @defaultValue false
     */
    asChild?: boolean;
    /**
     * Additional CSS class names to apply to the button.
     */
    className?: string;
    /**
     * When set, clicking the button opens a confirmation dialog. The
     * `onClick` handler only fires when the user confirms. The dialog's
     * confirm button is destructive when this one is, filled otherwise.
     */
    confirmOnClick?: IConfirmOnClick;
    /**
     * The size variant of the button.
     *
     * @defaultValue 'default'
     */
    size?: ButtonVariants['size'];
    /**
     * The visual style variant of the button.
     *
     * @defaultValue 'default'
     */
    variant?: ButtonVariants['variant'];
}

/**
 * A polymorphic button component with multiple visual variants and sizes.
 * Supports rendering as a child element via the `asChild` prop using Radix Slot.
 * When {@link IConfirmOnClick | confirmOnClick} is provided, the button opens a
 * confirmation dialog before invoking the click handler.
 */
function Button({
    asChild = false,
    className,
    confirmOnClick,
    onClick,
    size = 'default',
    variant = 'default',
    ...props
}: React.PropsWithChildren<IButtonProps>) {
    const Comp = asChild ? Slot.Root : 'button';
    const { __ } = useI18N();

    const buttonElement = (
        <Comp
            className={cn(buttonVariants({ className, size, variant }))}
            data-size={size}
            data-slot="button"
            data-variant={variant}
            onClick={confirmOnClick ? undefined : onClick}
            {...props}
        />
    );

    if (!confirmOnClick) return buttonElement;

    // A filled button confirms in its own style (a destructive action stays
    // red); a quiet one (outline, ghost…) with the main style, both for
    // contrast and to stand apart from Cancel.
    const confirmVariant =
        variant === 'destructive' ? 'destructive' : 'default';

    return (
        <AlertDialog>
            <AlertDialogTrigger asChild>{buttonElement}</AlertDialogTrigger>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>
                        {confirmOnClick.title ?? __('Are you sure?')}
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                        {confirmOnClick.message ??
                            __('This action cannot be undone.')}
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>{__('Cancel')}</AlertDialogCancel>
                    <AlertDialogAction
                        className={cn(
                            buttonVariants({ variant: confirmVariant }),
                        )}
                        onClick={onClick}
                    >
                        {__('Confirm')}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}

export { Button, type IButtonProps, type IConfirmOnClick };
