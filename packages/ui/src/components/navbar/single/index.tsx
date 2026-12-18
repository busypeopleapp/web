import * as React from 'react';

import { LocaleButton } from '@busypeople/ui/buttons/locale';
import { ThemeButton } from '@busypeople/ui/buttons/theme';
import { cn } from '@busypeople/ui/lib/utils';

interface ISingleNavbarProps extends React.ComponentProps<'nav'> {
    /**
     * Additional CSS class names to apply to the nav element.
     */
    className?: string;
}

/**
 * Navigation bar for single-column layout pages.
 * Displays a {@link LocaleButton} and {@link ThemeButton} aligned to the right.
 *
 * @remarks Requires {@link I18NProvider} and {@link ThemeProvider} in the component tree.
 */
function SingleNavbar({ className, ...props }: ISingleNavbarProps) {
    return (
        <nav
            className={cn(
                'flex',
                'gap-1',
                'items-center',
                'justify-end',
                'px-4',
                'py-2',

                className,
            )}
            data-slot="single-navbar"
            {...props}
        >
            <LocaleButton />
            <ThemeButton />
        </nav>
    );
}

export { SingleNavbar, type ISingleNavbarProps };
