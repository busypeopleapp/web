import { cn } from '@busypeople/ui/lib/utils';

import { cva } from 'class-variance-authority';

/** Classes of a button, by variant and size (see `Button`). */
const buttonVariants = cva(
    [
        "[&_svg:not([class*='size-'])]:size-4",
        '[&_svg]:pointer-events-none',
        '[&_svg]:shrink-0',
        'aria-invalid:border-destructive',
        'aria-invalid:ring-destructive/20',
        'cursor-pointer',
        'dark:aria-invalid:ring-destructive/40',
        'disabled:cursor-default',
        'disabled:opacity-50',
        'disabled:pointer-events-none',
        'focus-visible:border-ring',
        'focus-visible:ring-[3px]',
        'focus-visible:ring-ring/50',
        'font-medium',
        'gap-2',
        'inline-flex',
        'items-center',
        'justify-center',
        'outline-none',
        'rounded-md',
        'shrink-0',
        'text-sm',
        'transition-all',
        'whitespace-nowrap',
    ],
    {
        defaultVariants: {
            size: 'default',
            variant: 'default',
        },
        variants: {
            size: {
                default: cn('h-9', 'has-[>svg]:px-3', 'px-4', 'py-2'),
                icon: 'size-9',
                'icon-lg': 'size-10',
                'icon-sm': 'size-8',
                'icon-xs': cn(
                    "[&_svg:not([class*='size-'])]:size-3",
                    'rounded-md',
                    'size-6',
                ),
                lg: cn('h-10', 'has-[>svg]:px-4', 'px-6', 'rounded-md'),
                sm: cn(
                    'gap-1.5',
                    'h-8',
                    'has-[>svg]:px-2.5',
                    'px-3',
                    'rounded-md',
                ),
                xs: cn(
                    "[&_svg:not([class*='size-'])]:size-3",
                    'gap-1',
                    'h-6',
                    'has-[>svg]:px-1.5',
                    'px-2',
                    'rounded-md',
                    'text-xs',
                ),
            },
            variant: {
                default: cn(
                    'bg-primary',
                    'text-primary-foreground',
                    'hover:bg-primary/90',
                ),
                destructive: cn(
                    'bg-destructive',
                    'dark:bg-destructive/60',
                    'dark:focus-visible:ring-destructive/40',
                    'focus-visible:ring-destructive/20',
                    'hover:bg-destructive/90',
                    'text-white',
                ),
                ghost: cn(
                    'dark:hover:bg-accent/50',
                    'hover:bg-accent',
                    'hover:text-accent-foreground',
                ),
                info: cn(
                    'bg-sky-700',
                    'focus-visible:ring-sky-700/40',
                    'hover:bg-sky-800',
                    'text-white',
                ),
                link: cn(
                    'hover:underline',
                    'text-primary',
                    'underline-offset-4',
                ),
                outline: cn(
                    'bg-background',
                    'border',
                    'dark:bg-input/30',
                    'dark:border-input',
                    'dark:hover:bg-input/50',
                    'hover:bg-accent',
                    'hover:text-accent-foreground',
                    'shadow-xs',
                ),
                secondary: cn(
                    'bg-secondary',
                    'hover:bg-secondary/80',
                    'text-secondary-foreground',
                ),
            },
        },
    },
);

export { buttonVariants };
