import { Link, useLocation } from 'react-router';

import { PreferencesSection } from '@busypeople/app/pages/common/preferences/section';
import usePlatform from '@busypeople/app/platform/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import {
    ArrowRight,
    LockKeyhole,
    Plug,
    Scale,
    ShieldCheck,
    SlidersHorizontal,
    Video,
} from 'lucide-react';

/**
 * The user's other settings pages (also in the sidebar), at the bottom of
 * each: all but the one shown; then the version running.
 */
export function MoreSettingsSection() {
    const { __, __p } = useI18N();
    const { version } = usePlatform();
    const { pathname } = useLocation();
    const links = [
        {
            description: __(
                'Your picture, name, appearance, language and region.',
            ),
            href: '/preferences',
            icon: SlidersHorizontal,
            label: __('Preferences'),
        },
        {
            description: __('Camera, microphone, background and sounds.'),
            href: '/preferences/calls',
            icon: Video,
            label: __('Calls'),
        },
        {
            description: __(
                'Your second factors, recovery codes and trusted browsers.',
            ),
            href: '/preferences/security',
            icon: LockKeyhole,
            label: __('Security'),
        },
        {
            description: __('Your devices and your key backup.'),
            href: '/preferences/encryption',
            icon: ShieldCheck,
            label: __('Encryption'),
        },
        {
            description: __('The AI apps you allowed to use this workspace.'),
            href: '/preferences/connected-apps',
            icon: Plug,
            label: __('Connected apps'),
        },
        {
            description: __(
                'The open source packages BusyPeople is made with, and their licenses.',
            ),
            href: '/licences',
            icon: Scale,
            label: __p('navigation-settings', 'Licenses'),
        },
    ].filter((link) => link.href !== pathname);
    return (
        <PreferencesSection id="more" title={__('More settings')}>
            <div className={cn('gap-3', 'grid', 'sm:grid-cols-2')}>
                {links.map((link) => (
                    <Link
                        className={cn(
                            'bg-card',
                            'border',
                            'flex',
                            'gap-3',
                            'group',
                            'hover:bg-accent',
                            'items-start',
                            'p-4',
                            'rounded-lg',
                            'transition-colors',
                        )}
                        key={link.href}
                        to={link.href}
                    >
                        <link.icon
                            className={cn(
                                'mt-0.5',
                                'shrink-0',
                                'size-4',
                                'text-muted-foreground',
                            )}
                        />
                        <span
                            className={cn(
                                'flex',
                                'flex-1',
                                'flex-col',
                                'gap-0.5',
                                'min-w-0',
                            )}
                        >
                            <span className={cn('font-medium', 'text-sm')}>
                                {link.label}
                            </span>
                            <span
                                className={cn(
                                    'text-muted-foreground',
                                    'text-sm',
                                )}
                            >
                                {link.description}
                            </span>
                        </span>
                        <ArrowRight
                            className={cn(
                                'group-hover:translate-x-0.5',
                                'mt-0.5',
                                'shrink-0',
                                'size-4',
                                'text-muted-foreground',
                                'transition-transform',
                            )}
                        />
                    </Link>
                ))}
            </div>
            {/* Which release runs, for support. */}
            <p
                className={cn('mt-4', 'text-muted-foreground', 'text-xs')}
                data-slot="app-version"
            >
                {__('BusyPeople %s', version)}
            </p>
        </PreferencesSection>
    );
}
