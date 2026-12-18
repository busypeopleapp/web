import { Fragment, type ReactNode } from 'react';
import { Link } from 'react-router';

import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Home, LibraryBig } from 'lucide-react';

/** A breadcrumb step: a link but for the last one. */
export interface IDocsCrumb {
    href?: string;
    /** Its icon, before the label: the one the documents show for it. */
    icon?: React.ComponentType<{ className?: string }>;
    label: string;
}

/**
 * The slim header of a folder or page, stuck to the top as it scrolls:
 * where it is (Home / Documents, then `breadcrumb`: its folders), then its
 * actions on the right.
 */
export function DocsHeader({
    breadcrumb,
    children,
}: {
    /** After Home / Documents; empty on the documents' home. */
    breadcrumb: IDocsCrumb[];
    /** Its actions, on the right. */
    children?: ReactNode;
}) {
    const { __ } = useI18N();
    const crumbs: IDocsCrumb[] = [
        { href: '/', icon: Home, label: __('Home') },
        { href: '/docs', icon: LibraryBig, label: __('Documents') },
        ...breadcrumb,
    ];
    return (
        <header
            className={cn(
                'backdrop-blur',
                'bg-background/95',
                'border-b',
                'flex',
                'gap-2',
                'items-center',
                'lg:top-0',
                'min-h-13',
                'px-4',
                'py-2',
                'sticky',
                // Below the small screens' top bar.
                'top-14',
                'z-30',
            )}
            data-slot="docs-header"
        >
            <nav
                aria-label={__('Breadcrumb')}
                className={cn('flex-1', 'min-w-0')}
            >
                <ol
                    className={cn(
                        'flex',
                        'gap-1.5',
                        'items-center',
                        'min-w-0',
                        'text-muted-foreground',
                        'text-sm',
                    )}
                >
                    {crumbs.map((crumb, index) => {
                        const last = index === crumbs.length - 1;
                        const Icon = crumb.icon;
                        // The icon kept, the label cut short.
                        const label = (
                            <>
                                {Icon && (
                                    <Icon
                                        className={cn('shrink-0', 'size-3.5')}
                                    />
                                )}
                                <span className={cn('truncate')}>
                                    {crumb.label}
                                </span>
                            </>
                        );
                        return (
                            <Fragment key={`${crumb.href ?? ''}:${index}`}>
                                {index > 0 && (
                                    <li aria-hidden className={cn('shrink-0')}>
                                        /
                                    </li>
                                )}
                                <li
                                    aria-current={last ? 'page' : undefined}
                                    className={cn(
                                        'flex',
                                        'gap-1',
                                        'items-center',
                                        'min-w-0',

                                        last && 'font-medium',
                                        last && 'text-foreground',
                                        !last && 'shrink',
                                    )}
                                >
                                    {crumb.href && !last ? (
                                        <Link
                                            className={cn(
                                                'flex',
                                                'gap-1',
                                                'hover:text-foreground',
                                                'items-center',
                                                'min-w-0',
                                            )}
                                            to={crumb.href}
                                        >
                                            {label}
                                        </Link>
                                    ) : (
                                        label
                                    )}
                                </li>
                            </Fragment>
                        );
                    })}
                </ol>
            </nav>
            {children && (
                <div
                    className={cn('flex', 'gap-1', 'items-center', 'shrink-0')}
                >
                    {children}
                </div>
            )}
        </header>
    );
}
