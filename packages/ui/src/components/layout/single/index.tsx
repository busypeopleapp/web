import React, { PropsWithChildren } from 'react';

import SingleBackground from '@busypeople/ui/backgrounds/single';
import { cn } from '@busypeople/ui/lib/utils';

interface ISingleLayoutProps {
    /**
     * Additional classes applied to the root container.
     */
    className?: string;
    /**
     * The main content rendered in the center of the page.
     */
    content: React.ReactNode;
    /**
     * Additional classes applied to the box wrapping the content.
     */
    contentClassName?: string;
    /**
     * Optional footer at the bottom.
     */
    footer?: React.ReactNode;
    /**
     * Optional sticky navigation bar at the top.
     */
    navbar?: React.ReactNode;
    /**
     * A plain color of the theme behind the content, without the animation:
     * for something to read.
     */
    plain?: boolean;
}

/**
 * A full-height single-column layout with optional sticky navbar and footer.
 * The main content is centered both vertically and horizontally.
 */
const Single = ({
    className,
    content,
    contentClassName,
    footer,
    navbar,
    plain = false,
}: PropsWithChildren<ISingleLayoutProps>) => {
    return (
        <>
            {!plain && (
                <SingleBackground className={cn('hidden', 'md:block')} />
            )}
            <div className={cn('absolute', 'min-h-svh', 'w-full')}>
                <div
                    className={cn(
                        'flex',
                        'flex-col',
                        'min-h-svh',
                        plain && cn('bg-muted', 'dark:bg-background'),
                        className,
                    )}
                >
                    {navbar && (
                        <header
                            className={cn(
                                'backdrop-blur',
                                'bg-background/95',
                                'sticky',
                                'supports-backdrop-filter:bg-background/60',
                                'top-0',
                                'w-full',
                                'z-50',
                            )}
                        >
                            {navbar}
                        </header>
                    )}
                    <main
                        className={cn(
                            'flex',
                            'flex-1',
                            'items-center',
                            'justify-center',
                            'md:px-0',
                            'px-2',
                        )}
                    >
                        {content && (
                            <div
                                className={cn(
                                    'bg-background',
                                    'md:max-w-xl',
                                    'p-4',
                                    'w-full',

                                    contentClassName,
                                )}
                            >
                                {content}
                            </div>
                        )}
                    </main>
                    {footer && (
                        <footer className={cn('bg-background')}>
                            {footer}
                        </footer>
                    )}
                </div>
            </div>
        </>
    );
};

export { Single as SingleLayout };
export type { ISingleLayoutProps };
