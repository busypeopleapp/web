import * as React from 'react';

import { cn } from '@busypeople/ui/lib/utils';

import { Collapsible as CollapsiblePrimitive } from 'radix-ui';

/**
 * A component that expands/collapses content, built on Radix UI's
 * Collapsible primitive.
 *
 * Composed of `Collapsible`, `CollapsibleTrigger`, and
 * `CollapsibleContent`.
 */
function Collapsible({
    ...props
}: React.ComponentProps<typeof CollapsiblePrimitive.Root>) {
    return <CollapsiblePrimitive.Root data-slot="collapsible" {...props} />;
}

/**
 * The button that toggles the collapsed state.
 */
function CollapsibleTrigger({
    ...props
}: React.ComponentProps<typeof CollapsiblePrimitive.Trigger>) {
    return (
        <CollapsiblePrimitive.Trigger
            data-slot="collapsible-trigger"
            {...props}
        />
    );
}

/**
 * The content that is shown or hidden depending on the collapsed state.
 *
 * Animates open/close via `data-[state=open]` and `data-[state=closed]`
 * attributes. Apply Tailwind animation utilities to these selectors for
 * smooth transitions.
 */
function CollapsibleContent({
    className,
    ...props
}: React.ComponentProps<typeof CollapsiblePrimitive.Content>) {
    return (
        <CollapsiblePrimitive.Content
            className={cn(
                'overflow-hidden',
                'data-[state=closed]:animate-collapsible-up',
                'data-[state=open]:animate-collapsible-down',

                className,
            )}
            data-slot="collapsible-content"
            {...props}
        />
    );
}

export { Collapsible, CollapsibleContent, CollapsibleTrigger };
