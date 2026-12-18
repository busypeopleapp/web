import * as React from 'react';

import { cn } from '@busypeople/ui/lib/utils';

import { cva, type VariantProps } from 'class-variance-authority';
import {
    CircleAlert,
    CircleCheck,
    Info,
    type LucideIcon,
    TriangleAlert,
} from 'lucide-react';

/** Variant definitions for the Alert component. */
const alertVariants = cva(
    [
        '[&>svg]:size-4',
        '[&>svg]:text-current',
        '[&>svg]:translate-y-0.5',
        'border',
        'gap-y-0.5',
        'grid',
        'grid-cols-[0_1fr]',
        'has-[>svg]:gap-x-3',
        'has-[>svg]:grid-cols-[--spacing(4)_1fr]',
        'items-start',
        'px-4',
        'py-3',
        'relative',
        'rounded-lg',
        'text-sm',
        'w-full',
    ],
    {
        // The look last: its background wins over the variant's.
        defaultVariants: {
            look: 'flat',
            variant: 'default',
        },
        variants: {
            // Flat: tinted, no border. Outline: on the card, bordered.
            look: {
                flat: 'border-transparent',
                outline: cn('bg-card', 'border-border'),
            },
            variant: {
                // Information.
                default: cn('bg-muted', 'text-foreground'),
                destructive: cn(
                    '*:data-[slot=alert-description]:text-destructive/90',
                    'bg-destructive/10',
                    'text-destructive',
                ),
                // Something went right (codes matching…).
                success: cn(
                    '*:data-[slot=alert-description]:text-success/90',
                    'bg-success/10',
                    'text-success',
                ),
                warning: cn(
                    '*:data-[slot=alert-description]:text-warning/90',
                    'bg-warning/10',
                    'text-warning',
                ),
            },
        },
    },
);

type AlertVariant = NonNullable<VariantProps<typeof alertVariants>['variant']>;

/** The icon each kind of alert shows. */
const ICONS: Record<AlertVariant, LucideIcon> = {
    default: Info,
    destructive: CircleAlert,
    success: CircleCheck,
    warning: TriangleAlert,
};

/**
 * Alert container that displays a callout message, with its kind's icon
 * (information, error, warning, success) unless it brings its own or
 * `icon` is false. Flat (tinted, rounded) by default, or `look="outline"`.
 * Renders a `role="alert"` region.
 *
 * @example
 * ```tsx
 * <Alert variant="destructive">
 *   <AlertTitle>Error</AlertTitle>
 *   <AlertDescription>Something went wrong.</AlertDescription>
 * </Alert>
 * ```
 */
function Alert({
    children,
    className,
    icon = true,
    look,
    variant,
    ...props
}: React.ComponentProps<'div'> &
    VariantProps<typeof alertVariants> & {
        /** False: no icon (the kind's one shows unless it brings its own). */
        icon?: boolean;
    }) {
    // Its own icon: anything but a title or a description.
    const ownIcon = React.Children.toArray(children).some(
        (child) =>
            React.isValidElement(child) &&
            child.type !== AlertTitle &&
            child.type !== AlertDescription,
    );
    const Icon = ICONS[variant ?? 'default'];
    return (
        <div
            className={cn(alertVariants({ look, variant }), className)}
            data-slot="alert"
            role="alert"
            {...props}
        >
            {icon && !ownIcon && <Icon aria-hidden data-slot="alert-icon" />}
            {children}
        </div>
    );
}

/**
 * Title element for an {@link Alert}.
 * Renders a single-line, bold heading inside the alert grid.
 */
function AlertTitle({ className, ...props }: React.ComponentProps<'div'>) {
    return (
        <div
            className={cn(
                'col-start-2',
                'font-medium',
                'line-clamp-1',
                'min-h-4',
                'tracking-tight',

                className,
            )}
            data-slot="alert-title"
            {...props}
        />
    );
}

/**
 * Description element for an {@link Alert}.
 * Renders secondary, muted text beneath the alert title.
 */
function AlertDescription({
    className,
    ...props
}: React.ComponentProps<'div'>) {
    return (
        <div
            className={cn(
                '[&_p]:leading-relaxed',
                'col-start-2',
                'gap-1',
                'grid',
                'justify-items-start',
                'text-muted-foreground',
                'text-sm',

                className,
            )}
            data-slot="alert-description"
            {...props}
        />
    );
}

export { Alert, AlertTitle, AlertDescription };
