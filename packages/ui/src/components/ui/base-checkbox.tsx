import * as React from 'react';

import { cn } from '@busypeople/ui/lib/utils';

import { CheckIcon } from 'lucide-react';
import { Checkbox as CheckboxPrimitive } from 'radix-ui';

interface IBaseCheckboxProps extends React.ComponentProps<
    typeof CheckboxPrimitive.Root
> {
    /**
     * Additional CSS class names to apply to the checkbox root.
     */
    className?: string;
}

/**
 * A styled checkbox built on Radix UI's `Checkbox` primitive.
 *
 * Supports checked, unchecked, disabled, and invalid states with
 * focus-visible ring styling. Renders a {@link CheckIcon} when checked.
 */
function BaseCheckbox({ className, ...props }: IBaseCheckboxProps) {
    return (
        <CheckboxPrimitive.Root
            className={cn(
                'aria-invalid:border-destructive',
                'aria-invalid:ring-destructive/20',
                'border',
                'border-input',
                'dark:aria-invalid:ring-destructive/40',
                'dark:bg-input/30',
                'dark:data-[state=checked]:bg-primary',
                'data-[state=checked]:bg-primary',
                'data-[state=checked]:border-primary',
                'data-[state=checked]:text-primary-foreground',
                'disabled:cursor-not-allowed',
                'disabled:opacity-50',
                'focus-visible:border-ring',
                'focus-visible:ring-[3px]',
                'focus-visible:ring-ring/50',
                'outline-none',
                'peer',
                'rounded-lg',
                'shadow-xs',
                'shrink-0',
                'size-4',
                'transition-shadow',

                className,
            )}
            data-slot="checkbox"
            {...props}
        >
            <CheckboxPrimitive.Indicator
                className={cn(
                    'grid',
                    'place-content-center',
                    'text-current',
                    'transition-none',
                )}
                data-slot="checkbox-indicator"
            >
                <CheckIcon className="size-3.5" />
            </CheckboxPrimitive.Indicator>
        </CheckboxPrimitive.Root>
    );
}

export { BaseCheckbox, type IBaseCheckboxProps };
