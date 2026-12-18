import * as React from 'react';

import { fullName, memberPosition } from '@busypeople/lib/members/names';
import { DateTime } from '@busypeople/lib/time/types';
import type {
    WorkspacesApi,
    WorkspacesWorkspaceMemberOutput,
} from '@busypeople/server/client/api';
import { Avatar, type IAvatarProps } from '@busypeople/ui/components/avatar';
import { Badge } from '@busypeople/ui/components/badge';
import { BotBadge } from '@busypeople/ui/components/bot-badge';
import { Button } from '@busypeople/ui/components/button';
import {
    HoverCard,
    HoverCardContent,
    HoverCardTrigger,
} from '@busypeople/ui/components/hover-card';
import {
    MemberFreeSlot,
    MemberLocalTime,
} from '@busypeople/ui/components/member-availability';
import { MemberPicture } from '@busypeople/ui/components/member-picture';
import { PresenceDot } from '@busypeople/ui/components/presence-dot';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useAvatarURL from '@busypeople/ui/hooks/members/use-avatar-url';
import {
    memberAvatarName,
    useMember,
    useMemberDisplayName,
} from '@busypeople/ui/hooks/members/use-member';
import { useReferences } from '@busypeople/ui/hooks/references/use';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import { avatarVariants } from '@busypeople/ui/lib/avatar';
import { canMessageBot, isBot } from '@busypeople/ui/lib/member';
import { cn } from '@busypeople/ui/lib/utils';

import {
    AtSign,
    ExternalLink,
    Hourglass,
    LoaderCircle,
    Mail,
    MessageCircle,
    Shield,
} from 'lucide-react';

interface IUserProps {
    /**
     * The workspaces API client used to resolve the user identifier via
     * `workspacesMembersUserIdGet`. The workspace API is used (rather than
     * the users API) because the latter is restricted to instance admins.
     */
    api: WorkspacesApi;
    /**
     * Additional CSS class names applied to the rendered element.
     */
    className?: string;
    /**
     * Identifier of the user to resolve. `null` (cleared once their data was
     * erased from the workspace): a former member.
     */
    id: null | string | undefined;
    /**
     * Identifier of the workspace the member belongs to.
     */
    workspaceId: string;
}

/** Details shown when hovering a user's name or avatar. */
function MemberCard({
    member,
    workspaceId,
}: {
    member: WorkspacesWorkspaceMemberOutput;
    workspaceId: string;
}) {
    if (isBot(member)) return <BotCard member={member} />;
    return <PersonCard member={member} workspaceId={workspaceId} />;
}

/**
 * An integration's bot, on hover: its logo, name and handle, what it does,
 * its site, and a direct chat when it answers.
 */
function BotCard({ member }: { member: WorkspacesWorkspaceMemberOutput }) {
    const { __, locale } = useI18N();
    const displayName = useMemberDisplayName();
    const { linkComponent: Link } = useReferences();
    const bot = member.bot;
    if (!bot) return null;
    const chatHref = `/chats/with/${encodeURIComponent(member.user_id)}`;
    const message = (
        <>
            <MessageCircle aria-hidden />
            {__('Send a message')}
        </>
    );
    const added =
        DateTime.fromISO(bot.added_at)
            .setLocale(locale?.luxonCode ?? 'en-US')
            .toLocaleString(DateTime.DATE_MED) ?? '';
    return (
        <HoverCardContent
            className={cn('max-w-[calc(100vw-2rem)]', 'w-96')}
            data-slot="user-card"
        >
            <div className={cn('flex', 'flex-col', 'gap-2')}>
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
                            className={cn('font-medium', 'text-sm', 'truncate')}
                            data-slot="user-card-full-name"
                        >
                            {displayName(member)}
                        </span>
                        <BotBadge
                            className={cn('self-start')}
                            removed={bot.removed}
                        />
                    </div>
                </div>
                <div
                    className={cn(
                        'flex',
                        'gap-1.5',
                        'items-center',
                        'text-muted-foreground',
                        'text-xs',
                    )}
                    data-slot="user-card-handle"
                >
                    <AtSign aria-hidden className={cn('size-3.5')} />
                    {bot.handle}
                </div>
                {bot.description && (
                    <p
                        className={cn('text-sm', 'whitespace-pre-line')}
                        data-slot="user-card-description"
                    >
                        {bot.description}
                    </p>
                )}
                {bot.homepage_url && (
                    <a
                        className={cn(
                            'flex',
                            'gap-1.5',
                            'hover:underline',
                            'items-center',
                            'text-muted-foreground',
                            'text-xs',
                        )}
                        data-slot="user-card-homepage"
                        href={bot.homepage_url}
                        rel="noopener noreferrer"
                        target="_blank"
                    >
                        <ExternalLink
                            aria-hidden
                            className={cn('shrink-0', 'size-3.5')}
                        />
                        <span className={cn('truncate')}>
                            {bot.homepage_url}
                        </span>
                    </a>
                )}
                <div
                    className={cn('text-muted-foreground', 'text-xs')}
                    data-slot="user-card-since"
                >
                    {__('Added on %s', added)}
                </div>
                {canMessageBot(member) && (
                    <Button
                        asChild
                        className={cn('mt-1', 'self-start')}
                        size="sm"
                        variant="outline"
                    >
                        {Link ? (
                            <Link href={chatHref}>{message}</Link>
                        ) : (
                            <a href={chatHref}>{message}</a>
                        )}
                    </Button>
                )}
            </div>
        </HoverCardContent>
    );
}

/** A person's details, on hover. */
function PersonCard({
    member,
    workspaceId,
}: {
    member: WorkspacesWorkspaceMemberOutput;
    workspaceId: string;
}) {
    const { __, locale } = useI18N();
    const { user } = useAuth();
    const isMe = !!user && user.id === member.user_id;
    const { chats, memberPictures } = useWorkspaceSettings();
    const displayName = useMemberDisplayName();
    // Seen large in the card on a click, when there's one to see.
    const viewable = memberPictures ? member.picture : null;
    const [zoomed, setZoomed] = React.useState(false);
    // Downloaded once asked for, then kept to fade back and forth.
    const [opened, setOpened] = React.useState(false);
    const { linkComponent: Link } = useReferences();
    // Someone else, with an account, while direct messages are on.
    const canMessage =
        chats.privateEnabled && member.account === 'active' && !!user && !isMe;
    const chatHref = `/chats/with/${encodeURIComponent(member.user_id)}`;
    const message = (
        <>
            <MessageCircle aria-hidden />
            {__('Send a message')}
        </>
    );
    const full = fullName(member);
    const position = memberPosition(member);
    const since =
        DateTime.fromISO(member.since)
            .setLocale(locale?.luxonCode ?? 'en-US')
            .toLocaleString(DateTime.DATE_MED) ?? '';

    return (
        <HoverCardContent
            // Wide enough for its lines (the free slot's) not to wrap.
            className={cn('max-w-[calc(100vw-2rem)]', 'w-96')}
            data-slot="user-card"
        >
            <div className={cn('relative')}>
                <div
                    aria-hidden={zoomed || undefined}
                    className={cn(
                        'duration-300',
                        'flex',
                        'flex-col',
                        'gap-2',
                        'transition-opacity',

                        zoomed && ['opacity-0', 'pointer-events-none'],
                    )}
                    inert={zoomed}
                >
                    <div className={cn('flex', 'gap-3', 'items-center')}>
                        {/* No tooltip on it: the name is beside it. */}
                        {viewable ? (
                            <button
                                aria-label={__('See the picture')}
                                className={cn(
                                    'cursor-zoom-in',
                                    'focus-visible:outline-none',
                                    'focus-visible:ring-2',
                                    'focus-visible:ring-ring',
                                    'rounded-full',
                                    'shrink-0',
                                )}
                                data-slot="user-card-picture"
                                type="button"
                                onClick={() => {
                                    setOpened(true);
                                    setZoomed(true);
                                }}
                            >
                                <MemberPicture
                                    colorKey={member.user_id}
                                    name={memberAvatarName(member)}
                                    picture={member.picture}
                                    size="xl"
                                    title=""
                                />
                            </button>
                        ) : (
                            <MemberPicture
                                colorKey={member.user_id}
                                name={memberAvatarName(member)}
                                picture={member.picture}
                                size="xl"
                                title=""
                            />
                        )}
                        <div className={cn('flex', 'flex-col', 'min-w-0')}>
                            {member.nickname && (
                                <span
                                    className={cn('font-medium', 'text-sm')}
                                    data-slot="user-card-nickname"
                                >
                                    {member.nickname}
                                </span>
                            )}
                            {full && (
                                <span
                                    className={cn(
                                        member.nickname
                                            ? 'text-muted-foreground'
                                            : 'font-medium',
                                        'text-sm',
                                    )}
                                    data-slot="user-card-full-name"
                                >
                                    {full}
                                </span>
                            )}
                            {position && (
                                <span
                                    className={cn(
                                        'text-muted-foreground',
                                        'text-sm',
                                    )}
                                    data-slot="user-card-position"
                                >
                                    {position}
                                </span>
                            )}
                        </div>
                    </div>
                    {isMe && (
                        <Badge
                            className={cn('self-start')}
                            data-slot="user-card-me"
                            variant="secondary"
                        >
                            {__('This is you')}
                        </Badge>
                    )}
                    <div
                        className={cn(
                            'flex',
                            'gap-1.5',
                            'items-center',
                            'text-muted-foreground',
                            'text-xs',
                        )}
                        data-slot="user-card-email"
                    >
                        <Mail className={cn('size-3.5')} />
                        <a
                            className={cn('hover:underline')}
                            href={`mailto:${member.email}`}
                        >
                            {member.email}
                        </a>
                    </div>
                    {/* Their time against yours: nothing to say on your own. */}
                    {!isMe && <MemberLocalTime zone={member.time_zone} />}
                    {member.is_admin && (
                        <div
                            className={cn(
                                'flex',
                                'gap-1.5',
                                'items-center',
                                'text-xs',
                            )}
                            data-slot="user-card-admin"
                        >
                            <Shield className={cn('size-3.5')} />
                            {__('Workspace admin')}
                        </div>
                    )}
                    <div
                        className={cn('text-muted-foreground', 'text-xs')}
                        data-slot="user-card-since"
                    >
                        {__('Member since %s', since)}
                    </div>
                    {/* Invited, never signed in: said, nothing to plan yet. */}
                    {member.account === 'pending' && (
                        <div
                            className={cn(
                                'flex',
                                'gap-1.5',
                                'items-center',
                                'text-muted-foreground',
                                'text-xs',
                            )}
                            data-slot="user-card-pending"
                        >
                            <Hourglass
                                aria-hidden
                                className={cn('shrink-0', 'size-3.5')}
                            />
                            {__('Invited, hasn’t signed in yet')}
                        </div>
                    )}
                    {/* Someone else, signed in: when you're both free. */}
                    {member.account === 'active' && !!user && !isMe && (
                        <MemberFreeSlot
                            user={member.user_id}
                            workspaceId={workspaceId}
                        />
                    )}
                    {canMessage && (
                        <Button
                            asChild
                            className={cn('mt-1', 'self-start')}
                            size="sm"
                            variant="outline"
                        >
                            {Link ? (
                                <Link href={chatHref}>{message}</Link>
                            ) : (
                                <a href={chatHref}>{message}</a>
                            )}
                        </Button>
                    )}
                </div>
                {opened && viewable && (
                    <ZoomedPicture
                        name={displayName(member)}
                        picture={viewable}
                        shown={zoomed}
                        onClose={() => setZoomed(false)}
                    />
                )}
            </div>
        </HoverCardContent>
    );
}

/**
 * A member's picture, as large as their card: over its details, faded in
 * while they fade out; clicked, it fades back to them.
 */
function ZoomedPicture({
    name,
    onClose,
    picture,
    shown,
}: {
    name: string;
    onClose: () => void;
    picture: { color: string; id: string };
    shown: boolean;
}) {
    const { __ } = useI18N();
    const { failed, url } = useAvatarURL(picture.id, 'full');
    const [decoded, setDecoded] = React.useState<null | string>(null);
    const ready = !!url && decoded === url;
    return (
        <button
            aria-label={__('Back to the details')}
            className={cn(
                'absolute',
                'cursor-zoom-out',
                'duration-300',
                'flex',
                'focus-visible:outline-none',
                'inset-0',
                'items-center',
                'justify-center',
                'transition-opacity',

                shown ? 'opacity-100' : ['opacity-0', 'pointer-events-none'],
            )}
            data-slot="user-card-zoomed"
            tabIndex={shown ? 0 : -1}
            type="button"
            onClick={onClose}
        >
            {/* Square, as high as the card, never wider than it. */}
            <span
                className={cn(
                    'aspect-square',
                    'h-full',
                    'max-w-full',
                    'overflow-hidden',
                    'relative',
                    'rounded-2xl',
                )}
                style={{ backgroundColor: picture.color }}
            >
                {!ready && !failed && (
                    <LoaderCircle
                        aria-hidden
                        className={cn(
                            'absolute',
                            'animate-spin',
                            'inset-0',
                            'm-auto',
                            'motion-reduce:animate-none',
                            'size-8',
                            'text-white/80',
                        )}
                    />
                )}
                {url && (
                    <img
                        alt={name}
                        className={cn(
                            'duration-300',
                            'object-cover',
                            'size-full',
                            'transition-opacity',

                            ready ? 'opacity-100' : 'opacity-0',
                        )}
                        data-slot="user-card-zoomed-image"
                        key={url}
                        src={url}
                        onLoad={() => setDecoded(url)}
                    />
                )}
            </span>
        </button>
    );
}

/**
 * Resolves a user identifier within a workspace to a display name via the
 * provided workspaces API.
 *
 * Renders a {@link Skeleton} while loading, the resolved name on success, and
 * a muted-destructive "Unknown user" label when the lookup fails. A member
 * removed from the workspace is a muted "Deleted user", without their
 * details; no id, or one the workspace no longer knows (their data erased),
 * a muted "Former member", without details either.
 */
function User({ api, className, id, workspaceId }: IUserProps) {
    const { __ } = useI18N();
    const { error, former, member } = useMember(api, workspaceId, id);
    const memberDisplayName = useMemberDisplayName();

    if (former) {
        return (
            <span
                className={cn('text-muted-foreground', className)}
                data-slot="user-former"
            >
                {__('Former member')}
            </span>
        );
    }

    if (!member && !error) {
        return (
            <Skeleton
                className={cn('h-4', 'inline-block', 'w-24', className)}
                data-slot="user-loading"
            />
        );
    }

    if (!member) {
        return (
            <span
                className={cn('text-destructive/80', className)}
                data-slot="user-unknown"
            >
                {__('Unknown user')}
            </span>
        );
    }

    const bot = isBot(member);
    if (member.removed) {
        return (
            <span
                className={cn('text-muted-foreground', className)}
                data-slot="user-deleted"
            >
                {memberDisplayName(member)}
                {bot && (
                    <>
                        {' '}
                        <BotBadge removed />
                    </>
                )}
            </span>
        );
    }

    return (
        <HoverCard>
            <HoverCardTrigger asChild>
                {/* Its details open on hover: a hand, as on a link. */}
                <span
                    className={cn('cursor-pointer', className)}
                    data-slot="user"
                >
                    {memberDisplayName(member)}
                    {bot && (
                        <>
                            {' '}
                            <BotBadge />
                        </>
                    )}
                </span>
            </HoverCardTrigger>
            <MemberCard member={member} workspaceId={workspaceId} />
        </HoverCard>
    );
}

interface IUserAvatarProps extends IUserProps {
    /** Shows their presence: a dot in the corner while online, away… */
    presence?: boolean;
    size?: IAvatarProps['size'];
}

/**
 * Resolves a user identifier within a workspace to an {@link Avatar} (their
 * initials for now), with the same details as {@link User} on hover.
 *
 * Renders a round {@link Skeleton} while loading, and a "?" avatar labelled
 * "Unknown user" when the lookup fails, a blank one labelled "Deleted user"
 * for a member removed from the workspace, and a blank one labelled "Former
 * member" for no id or one the workspace no longer knows. With `presence`,
 * a dot in the corner shows whether they're online, away or not to be
 * disturbed.
 */
function UserAvatar({
    api,
    className,
    id,
    presence,
    size,
    workspaceId,
}: IUserAvatarProps) {
    const { __ } = useI18N();
    const { error, former, member } = useMember(api, workspaceId, id);
    const memberDisplayName = useMemberDisplayName();

    // No name, no details, no presence: who it was is gone.
    if (former) {
        return (
            <Avatar
                aria-label={__('Former member')}
                className={className}
                data-slot="user-avatar-former"
                name=""
                size={size}
                title={__('Former member')}
            />
        );
    }

    if (!member && !error) {
        return (
            <Skeleton
                className={cn(
                    avatarVariants({ size }),
                    'rounded-full',
                    className,
                )}
                data-slot="user-avatar-loading"
            />
        );
    }

    if (!member) {
        return (
            <Avatar
                aria-label={__('Unknown user')}
                className={className}
                data-slot="user-avatar-unknown"
                name="?"
                size={size}
                title={__('Unknown user')}
            />
        );
    }

    // A removed bot: its logo, faded, without details.
    if (member.removed && isBot(member)) {
        return (
            <MemberPicture
                aria-label={memberDisplayName(member)}
                bot={member.bot}
                className={cn('opacity-60', className)}
                colorKey={member.user_id}
                data-slot="user-avatar-deleted"
                name={memberAvatarName(member)}
                size={size}
                title={memberDisplayName(member)}
            />
        );
    }

    // No name, no details, no presence: who it was is gone.
    if (member.removed) {
        return (
            <Avatar
                aria-label={memberDisplayName(member)}
                className={className}
                data-slot="user-avatar-deleted"
                name=""
                size={size}
                title={memberDisplayName(member)}
            />
        );
    }

    const avatar = (
        <HoverCard>
            <HoverCardTrigger asChild>
                {/* The same color wherever they show; no tooltip: the hover
                    card says who it is. */}
                <MemberPicture
                    aria-label={memberDisplayName(member)}
                    bot={member.bot}
                    className={cn('cursor-pointer', className)}
                    colorKey={member.user_id}
                    name={memberAvatarName(member)}
                    picture={member.picture}
                    size={size}
                    title=""
                />
            </HoverCardTrigger>
            <MemberCard member={member} workspaceId={workspaceId} />
        </HoverCard>
    );
    // Bots have no presence.
    if (!presence || isBot(member)) return avatar;
    return (
        <span className={cn('inline-flex', 'relative', 'shrink-0')}>
            {avatar}
            <PresenceDot
                className={cn('-bottom-0.5', '-right-0.5', 'absolute')}
                user={member.user_id}
            />
        </span>
    );
}

/**
 * Something about a member (a mention in a message…) showing their details
 * on hover, as their name and avatar do: the same card, data and delay.
 * Left as is while they load, when they're unknown, for a member removed
 * from the workspace, and for a former member.
 */
function UserHoverCard({
    api,
    children,
    id,
    workspaceId,
}: React.PropsWithChildren<Omit<IUserProps, 'className'>>) {
    const { member } = useMember(api, workspaceId, id);
    if (!member || member.removed) return <>{children}</>;
    return (
        <HoverCard>
            <HoverCardTrigger asChild>{children}</HoverCardTrigger>
            <MemberCard member={member} workspaceId={workspaceId} />
        </HoverCard>
    );
}

export {
    User,
    UserAvatar,
    UserHoverCard,
    type IUserAvatarProps,
    type IUserProps,
};
