import type { MouseEvent, ReactNode } from 'react';

import { ZoneClock } from '@busypeople/app/pages/common/preferences/zone-clock';
import { MemberPicture } from '@busypeople/ui/components/member-picture';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import {
    memberAvatarName,
    useMember,
    useMemberDisplayName,
} from '@busypeople/ui/hooks/members/use-member';
import { useTheme } from '@busypeople/ui/hooks/theme/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { effectiveZone } from '@busypeople/ui/lib/time-zone';
import { cn } from '@busypeople/ui/lib/utils';

/** A choice made below, as a chip: a click goes to its section. */
function Fact({ children, to }: { children: ReactNode; to: string }) {
    const go = (event: MouseEvent) => {
        event.preventDefault();
        document
            .getElementById(to)
            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    return (
        <a
            className={cn(
                'bg-muted',
                'gap-1',
                'hover:text-foreground',
                'inline-flex',
                'items-center',
                'px-2.5',
                'py-0.5',
                'rounded-full',
                'text-muted-foreground',
                'text-xs',
                'transition-colors',
            )}
            href={`#${to}`}
            onClick={go}
        >
            {children}
        </a>
    );
}

/**
 * Who the preferences are for, and what they chose, at a glance: theme,
 * language and time zone (with the time there).
 */
export function PreferencesSummary({ id }: { id: string }) {
    const { __p, locale } = useI18N();
    const { user } = useAuth();
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const { theme } = useTheme();
    const displayName = useMemberDisplayName();
    const { member } = useMember(api, workspace?.id ?? '', user?.id ?? '');
    const email = user?.email ?? '';
    const name = member ? displayName(member) : email;
    const zone = effectiveZone(user?.time_zone);
    const themes = {
        dark: __p('Theme mode', 'Dark'),
        light: __p('Theme mode', 'Light'),
        system: __p('Theme mode', 'System'),
    };

    return (
        <section
            aria-label={__p('preferences-section', 'Summary')}
            className={cn(
                'bg-card',
                'border',
                'flex',
                'flex-wrap',
                'gap-4',
                'items-center',
                'p-5',
                'rounded-xl',
                'scroll-mt-6',
            )}
            data-slot="preferences-summary"
            id={id}
        >
            <MemberPicture
                className={cn('size-14', 'text-lg')}
                colorKey={user?.id}
                name={member ? memberAvatarName(member) : email}
                picture={member?.picture}
                width={56}
            />
            <div className={cn('flex', 'flex-col', 'gap-2', 'min-w-0')}>
                <div className={cn('flex', 'flex-col')}>
                    <span
                        className={cn(
                            'font-semibold',
                            'text-lg',
                            'tracking-tight',
                            'truncate',
                        )}
                    >
                        {name}
                    </span>
                    {name !== email && (
                        <span
                            className={cn(
                                'text-muted-foreground',
                                'text-sm',
                                'truncate',
                            )}
                        >
                            {email}
                        </span>
                    )}
                </div>
                <div className={cn('flex', 'flex-wrap', 'gap-1.5')}>
                    <Fact to="appearance">{themes[theme]}</Fact>
                    <Fact to="region">
                        {locale.flag} {locale.localizedName}
                    </Fact>
                    <Fact to="region">
                        {zone.replaceAll('_', ' ')} · <ZoneClock zone={zone} />
                    </Fact>
                </div>
            </div>
        </section>
    );
}
