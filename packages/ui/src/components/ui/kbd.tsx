import * as React from 'react';

import { cn } from '@busypeople/ui/lib/utils';

/** A key, as drawn in help and hints ("⌘K", "esc"). */
function Kbd({ className, ...props }: React.ComponentProps<'kbd'>) {
    return (
        <kbd
            className={cn(
                'bg-muted',
                'border',
                'font-mono',
                'font-semibold',
                'inline-block',
                'px-1.5',
                'py-0.5',
                'rounded',
                'text-[11px]',
                'text-muted-foreground',
                'whitespace-nowrap',

                className,
            )}
            data-slot="kbd"
            {...props}
        />
    );
}

export { Kbd };
