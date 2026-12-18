import * as React from 'react';

import { cn } from '@busypeople/ui/lib/utils';

/**
 * A surface container with rounded corners, border, and shadow.
 *
 * Compose with {@link CardHeader}, {@link CardContent}, {@link CardFooter},
 * and related sub-components to build structured card layouts.
 */
function Card({ className, ...props }: React.ComponentProps<'div'>) {
    return (
        <div
            className={cn(
                'bg-card',
                'border',
                'flex',
                'flex-col',
                'gap-6',
                'py-6',
                'rounded-xl',
                'shadow-sm',
                'text-card-foreground',

                className,
            )}
            data-slot="card"
            {...props}
        />
    );
}

/**
 * The header section of a {@link Card}.
 *
 * Supports a responsive grid layout that automatically accommodates
 * a {@link CardAction} slot when present.
 */
function CardHeader({ className, ...props }: React.ComponentProps<'div'>) {
    return (
        <div
            className={cn(
                '@container/card-header',
                '[.border-b]:pb-6',
                'auto-rows-min',
                'gap-2',
                'grid',
                'grid-rows-[auto_auto]',
                'has-data-[slot=card-action]:grid-cols-[1fr_auto]',
                'items-start',
                'px-6',

                className,
            )}
            data-slot="card-header"
            {...props}
        />
    );
}

/**
 * The primary title rendered inside a {@link CardHeader}.
 */
function CardTitle({ className, ...props }: React.ComponentProps<'div'>) {
    return (
        <div
            className={cn('leading-none', 'font-semibold', className)}
            data-slot="card-title"
            {...props}
        />
    );
}

/**
 * A secondary description rendered below {@link CardTitle} inside a
 * {@link CardHeader}.
 */
function CardDescription({ className, ...props }: React.ComponentProps<'div'>) {
    return (
        <div
            className={cn('text-muted-foreground', 'text-sm', className)}
            data-slot="card-description"
            {...props}
        />
    );
}

/**
 * An action slot positioned at the top-right of a {@link CardHeader}.
 *
 * When present, the header grid automatically switches to a two-column
 * layout to accommodate the action element.
 */
function CardAction({ className, ...props }: React.ComponentProps<'div'>) {
    return (
        <div
            className={cn(
                'col-start-2',
                'justify-self-end',
                'row-span-2',
                'row-start-1',
                'self-start',

                className,
            )}
            data-slot="card-action"
            {...props}
        />
    );
}

/**
 * The main body area of a {@link Card}, rendered between header and footer.
 */
function CardContent({ className, ...props }: React.ComponentProps<'div'>) {
    return (
        <div
            className={cn('px-6', className)}
            data-slot="card-content"
            {...props}
        />
    );
}

/**
 * The footer section of a {@link Card}, typically used for actions or
 * supplementary information.
 */
function CardFooter({ className, ...props }: React.ComponentProps<'div'>) {
    return (
        <div
            className={cn(
                '[.border-t]:pt-6',
                'flex',
                'items-center',
                'px-6',

                className,
            )}
            data-slot="card-footer"
            {...props}
        />
    );
}

export {
    Card,
    CardHeader,
    CardFooter,
    CardTitle,
    CardAction,
    CardDescription,
    CardContent,
};
