import * as React from 'react';

import { cn } from '@busypeople/ui/lib/utils';

import { CircleIcon } from 'lucide-react';
import { RadioGroup as RadioGroupPrimitive } from 'radix-ui';

/**
 * A set of checkable radio buttons where only one can be checked at a
 * time, built on Radix UI's RadioGroup primitive.
 */
function RadioGroup({
    className,
    ...props
}: React.ComponentProps<typeof RadioGroupPrimitive.Root>) {
    return (
        <RadioGroupPrimitive.Root
            className={cn(
                'flex',
                'flex-col',
                'gap-3',

                className,
            )}
            data-slot="radio-group"
            {...props}
        />
    );
}

/**
 * An individual radio button inside a {@link RadioGroup}.
 *
 * Renders a styled circle indicator that fills when selected.
 */
function RadioGroupItem({
    className,
    ...props
}: React.ComponentProps<typeof RadioGroupPrimitive.Item>) {
    return (
        <RadioGroupPrimitive.Item
            className={cn(
                'aria-invalid:border-destructive',
                'aria-invalid:ring-destructive/20',
                'aspect-square',
                'border',
                'border-input',
                'dark:aria-invalid:ring-destructive/40',
                'dark:bg-input/30',
                'data-[state=checked]:border-primary',
                'data-[state=checked]:text-primary',
                'disabled:cursor-not-allowed',
                'disabled:opacity-50',
                'focus-visible:border-ring',
                'focus-visible:ring-[3px]',
                'focus-visible:ring-ring/50',
                'outline-none',
                'rounded-full',
                'shadow-xs',
                'shrink-0',
                'size-4',
                'transition-shadow',

                className,
            )}
            data-slot="radio-group-item"
            {...props}
        >
            <RadioGroupPrimitive.Indicator
                className={cn('grid', 'place-content-center', 'text-current')}
                data-slot="radio-group-indicator"
            >
                <CircleIcon className={cn('fill-current', 'size-2')} />
            </RadioGroupPrimitive.Indicator>
        </RadioGroupPrimitive.Item>
    );
}

export { RadioGroup, RadioGroupItem };
