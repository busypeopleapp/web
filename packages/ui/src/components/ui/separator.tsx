import * as React from 'react';

import { cn } from '@busypeople/ui/lib/utils';

import { Separator as SeparatorPrimitive } from 'radix-ui';

/**
 * A visual divider between content sections, built on Radix UI's
 * Separator primitive.
 *
 * Renders as a horizontal or vertical line depending on the
 * `orientation` prop. Decorative by default (hidden from assistive
 * technology).
 *
 * @defaultValue orientation — `'horizontal'`
 * @defaultValue decorative — `true`
 */
function Separator({
    className,
    decorative = true,
    orientation = 'horizontal',
    ...props
}: React.ComponentProps<typeof SeparatorPrimitive.Root>) {
    return (
        <SeparatorPrimitive.Root
            className={cn(
                'bg-border',
                'data-[orientation=horizontal]:h-px',
                'data-[orientation=horizontal]:w-full',
                'data-[orientation=vertical]:h-full',
                'data-[orientation=vertical]:w-px',
                'shrink-0',

                className,
            )}
            data-slot="separator"
            decorative={decorative}
            orientation={orientation}
            {...props}
        />
    );
}

export { Separator };
