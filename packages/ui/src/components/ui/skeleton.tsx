import { cn } from '@busypeople/ui/lib/utils';

/**
 * Placeholder loading indicator with a pulsing animation.
 * Renders a rounded `div` with an accent background and `animate-pulse`.
 * Size the skeleton via `className` (e.g. `h-4 w-48`).
 *
 * @example
 * ```tsx
 * <Skeleton className="h-4 w-48" />
 * ```
 */
function Skeleton({ className, ...props }: React.ComponentProps<'div'>) {
    return (
        <div
            className={cn('animate-pulse rounded-md bg-accent', className)}
            data-slot="skeleton"
            {...props}
        />
    );
}

export { Skeleton };
