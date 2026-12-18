import { cn } from '@busypeople/ui/lib/utils';

import { cva } from 'class-variance-authority';

/** Classes of an avatar, by size (see `Avatar`). */
const avatarVariants = cva(
    [
        'inline-flex',
        'overflow-hidden',
        'relative',
        'rounded-full',
        'select-none',
        'shrink-0',
    ],
    {
        defaultVariants: { size: 'default' },
        variants: {
            size: {
                default: cn('size-8', 'text-xs'),
                lg: cn('size-10', 'text-sm'),
                sm: cn('size-6', 'text-[0.625rem]'),
                // A hover card's, beside the person's names.
                xl: cn('size-16', 'text-lg'),
            },
        },
    },
);

export { avatarVariants };
