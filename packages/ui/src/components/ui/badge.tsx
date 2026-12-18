import { cn } from '@busypeople/ui/lib/utils';

import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';

const badgeVariants = cva(
    [
        '[&>svg]:pointer-events-none',
        '[&>svg]:size-3',
        'aria-invalid:border-destructive',
        'aria-invalid:ring-destructive/20',
        'border',
        'border-transparent',
        'dark:aria-invalid:ring-destructive/40',
        'focus-visible:border-ring',
        'focus-visible:ring-[3px]',
        'focus-visible:ring-ring/50',
        'font-medium',
        'gap-1',
        'inline-flex',
        'items-center',
        'justify-center',
        'overflow-hidden',
        'px-2',
        'py-0.5',
        'rounded-full',
        'shrink-0',
        'text-xs',
        'transition-[color,box-shadow]',
        'w-fit',
        'whitespace-nowrap',
    ],
    {
        defaultVariants: {
            variant: 'default',
        },
        variants: {
            variant: {
                default: cn(
                    '[a&]:hover:bg-primary/90',
                    'bg-primary',
                    'text-primary-foreground',
                ),
                destructive: cn(
                    '[a&]:hover:bg-destructive/90',
                    'bg-destructive',
                    'dark:bg-destructive/60',
                    'dark:focus-visible:ring-destructive/40',
                    'focus-visible:ring-destructive/20',
                    'text-white',
                ),
                ghost: cn(
                    '[a&]:hover:bg-accent',
                    '[a&]:hover:text-accent-foreground',
                ),
                link: cn(
                    '[a&]:hover:underline',
                    'text-primary',
                    'underline-offset-4',
                ),
                outline: cn(
                    '[a&]:hover:bg-accent',
                    '[a&]:hover:text-accent-foreground',
                    'border-border',
                    'text-foreground',
                ),
                secondary: cn(
                    '[a&]:hover:bg-secondary/90',
                    'bg-secondary',
                    'text-secondary-foreground',
                ),
            },
        },
    },
);

type BadgeVariants = VariantProps<typeof badgeVariants>;

interface IBadgeProps extends React.ComponentProps<'span'>, BadgeVariants {
    /**
     * When true, the badge delegates rendering to its child element via Radix Slot,
     * merging props and behavior onto the child.
     *
     * @defaultValue false
     */
    asChild?: boolean;
    /**
     * Additional CSS class names to apply to the badge.
     */
    className?: string;
    /**
     * The visual style variant of the badge.
     *
     * @defaultValue 'default'
     */
    variant?: BadgeVariants['variant'];
}

/**
 * A small status indicator component with multiple visual variants.
 * Supports rendering as a child element via the `asChild` prop using Radix Slot.
 */
function Badge({
    asChild = false,
    className,
    variant = 'default',
    ...props
}: IBadgeProps) {
    const Comp = asChild ? Slot.Root : 'span';

    return (
        <Comp
            className={cn(badgeVariants({ variant }), className)}
            data-slot="badge"
            data-variant={variant}
            {...props}
        />
    );
}

export { Badge, type IBadgeProps };
