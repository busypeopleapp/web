import { RouterLink } from '@busypeople/app/layouts/router-link';
import { OutLink } from '@busypeople/app/pages/workspace/integrations/listing';
import { DATE_MED, formatDateTimeLocalized } from '@busypeople/lib/time/format';
import type { WorkspacesWorkspaceMemberOutput } from '@busypeople/server/client/api';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { BotBadge } from '@busypeople/ui/components/bot-badge';
import { Button } from '@busypeople/ui/components/button';
import { MemberPicture } from '@busypeople/ui/components/member-picture';
import { User } from '@busypeople/ui/components/user';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import {
    memberAvatarName,
    useMemberDisplayName,
} from '@busypeople/ui/hooks/members/use-member';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Blocks, ExternalLink } from 'lucide-react';

/**
 * An integration's bot, in the members page: what it is, who publishes it
 * and added it, where to get help and read its terms; nothing to change
 * here: its integration manages it. No screenshots: they come from the
 * integration's own server, for admins only.
 */
export function BotMemberDetail({
    member,
}: {
    member: WorkspacesWorkspaceMemberOutput;
}) {
    const { __, __p, locale } = useI18N();
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const displayName = useMemberDisplayName();
    const bot = member.bot;
    if (!bot) return null;
    const help = bot.support?.url
        ? bot.support.url
        : bot.support?.email
          ? `mailto:${bot.support.email}`
          : '';
    const links = [
        { href: help, label: __p('integration-link', 'Help') },
        {
            href: bot.documentation_url,
            label: __p('integration-link', 'Documentation'),
        },
        { href: bot.terms_url, label: __p('integration-link', 'Terms') },
        { href: bot.privacy_url, label: __p('integration-link', 'Privacy') },
    ].filter((link) => link.href);
    return (
        <div className={cn('flex', 'flex-col', 'gap-4', 'p-5')}>
            <div className={cn('flex', 'gap-3', 'items-center')}>
                <MemberPicture
                    bot={bot}
                    colorKey={member.user_id}
                    name={memberAvatarName(member)}
                    size="xl"
                    title=""
                />
                <div className={cn('flex', 'flex-col', 'gap-1', 'min-w-0')}>
                    <span
                        className={cn('font-semibold', 'text-lg', 'truncate')}
                    >
                        {displayName(member)}
                    </span>
                    <span className={cn('text-muted-foreground', 'text-sm')}>
                        @{bot.handle}
                    </span>
                    <BotBadge
                        className={cn('self-start')}
                        removed={bot.removed}
                    />
                </div>
            </div>
            {bot.summary && (
                <p className={cn('font-medium', 'text-sm')}>{bot.summary}</p>
            )}
            {bot.description && (
                <p className={cn('text-sm', 'whitespace-pre-line')}>
                    {bot.description}
                </p>
            )}
            <dl
                className={cn(
                    'gap-x-4',
                    'gap-y-2',
                    'grid',
                    'grid-cols-[auto_minmax(0,1fr)]',
                    'text-sm',
                )}
            >
                <dt className={cn('text-muted-foreground')}>
                    {__p('bot', 'Added')}
                </dt>
                <dd>
                    {formatDateTimeLocalized(bot.added_at, locale, DATE_MED)}
                </dd>
                {bot.added_by && workspace && (
                    <>
                        <dt className={cn('text-muted-foreground')}>
                            {__('Added by')}
                        </dt>
                        <dd>
                            <User
                                api={api}
                                id={bot.added_by}
                                workspaceId={workspace.id}
                            />
                        </dd>
                    </>
                )}
                {bot.publisher && (
                    <>
                        <dt className={cn('text-muted-foreground')}>
                            {__('Publisher')}
                        </dt>
                        <dd className={cn('min-w-0')}>
                            {bot.publisher.url ? (
                                <OutLink href={bot.publisher.url}>
                                    {bot.publisher.name}
                                </OutLink>
                            ) : (
                                bot.publisher.name
                            )}
                        </dd>
                    </>
                )}
                {bot.homepage_url && (
                    <>
                        <dt className={cn('text-muted-foreground')}>
                            {__('Website')}
                        </dt>
                        <dd className={cn('min-w-0')}>
                            <a
                                className={cn(
                                    'flex',
                                    'gap-1',
                                    'hover:underline',
                                    'items-center',
                                )}
                                href={bot.homepage_url}
                                rel="noopener noreferrer"
                                target="_blank"
                            >
                                <span className={cn('truncate')}>
                                    {bot.homepage_url}
                                </span>
                                <ExternalLink
                                    aria-hidden
                                    className={cn('shrink-0', 'size-3.5')}
                                />
                            </a>
                        </dd>
                    </>
                )}
            </dl>
            {links.length > 0 && (
                <ul
                    className={cn(
                        'flex',
                        'flex-wrap',
                        'gap-x-4',
                        'gap-y-1',
                        'text-sm',
                    )}
                    data-slot="bot-links"
                >
                    {links.map((link) => (
                        <li key={link.label}>
                            <OutLink href={link.href}>{link.label}</OutLink>
                        </li>
                    ))}
                </ul>
            )}
            <Alert>
                <AlertDescription>
                    {bot.removed
                        ? __(
                              'Its integration was removed: what it wrote stays, under its name.',
                          )
                        : __(
                              'Its integration manages this bot: its name, picture and rights change there.',
                          )}
                </AlertDescription>
            </Alert>
            {!bot.removed && (
                <Button asChild className={cn('self-start')} variant="outline">
                    <RouterLink
                        href={`/workspace/integrations/${encodeURIComponent(bot.integration)}`}
                    >
                        <Blocks aria-hidden />
                        {__('Open its integration')}
                    </RouterLink>
                </Button>
            )}
        </div>
    );
}
