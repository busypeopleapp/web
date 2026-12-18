import * as React from 'react';

import { cn } from '@busypeople/ui/lib/utils';

import { Switch as SwitchPrimitive } from 'radix-ui';

function Switch({
    className,
    size = 'default',
    ...props
}: React.ComponentProps<typeof SwitchPrimitive.Root> & {
    size?: 'sm' | 'default';
}) {
    return (
        <SwitchPrimitive.Root
            className={cn(
                'border',
                'border-transparent',
                'dark:data-[state=unchecked]:bg-input/80',
                'data-[size=default]:h-[1.15rem]',
                'data-[size=default]:w-8',
                'data-[size=sm]:h-3.5',
                'data-[size=sm]:w-6',
                'data-[state=checked]:bg-primary',
                'data-[state=unchecked]:bg-input',
                'disabled:cursor-not-allowed',
                'disabled:opacity-50',
                'focus-visible:border-ring',
                'focus-visible:ring-[3px]',
                'focus-visible:ring-ring/50',
                'group/switch',
                'inline-flex',
                'items-center',
                'outline-none',
                'peer',
                'rounded-full',
                'shadow-xs',
                'shrink-0',
                'transition-all',

                className,
            )}
            data-size={size}
            data-slot="switch"
            {...props}
        >
            <SwitchPrimitive.Thumb
                className={cn(
                    'bg-background',
                    'block',
                    'dark:data-[state=checked]:bg-primary-foreground',
                    'dark:data-[state=unchecked]:bg-foreground',
                    'data-[state=checked]:translate-x-[calc(100%-2px)]',
                    'data-[state=unchecked]:translate-x-0',
                    'group-data-[size=default]/switch:size-4',
                    'group-data-[size=sm]/switch:size-3',
                    'pointer-events-none',
                    'ring-0',
                    'rounded-full',
                    'transition-transform',
                )}
                data-slot="switch-thumb"
            />
        </SwitchPrimitive.Root>
    );
}

export { Switch };
