import * as React from 'react';

import { cn } from '@busypeople/ui/lib/utils';

import { Label as LabelPrimitive } from 'radix-ui';

interface ILabelProps extends React.ComponentProps<typeof LabelPrimitive.Root> {
    /**
     * Additional CSS class names to apply to the label.
     */
    className?: string;
}

/**
 * An accessible label component built on Radix UI's `Label` primitive.
 *
 * Automatically dims when a peer input is disabled or when nested inside a
 * group with `data-disabled="true"`.
 *
 * @remarks Pair with {@link Input} or any form control to provide an
 * accessible text label.
 */
function Label({ className, ...props }: ILabelProps) {
    return (
        <LabelPrimitive.Root
            className={cn(
                'flex',
                'font-medium',
                'gap-2',
                'group-data-[disabled=true]:opacity-50',
                'group-data-[disabled=true]:pointer-events-none',
                'items-center',
                'leading-none',
                'peer-disabled:cursor-not-allowed',
                'peer-disabled:opacity-50',
                'select-none',
                'text-sm',

                className,
            )}
            data-slot="label"
            {...props}
        />
    );
}

export { Label, type ILabelProps };
