import * as React from 'react';
import { Link } from 'react-router';

import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import {
    chatIcon,
    directPeer,
} from '@busypeople/app/pages/workspace/chats/chat-name';
import { ChatsGate } from '@busypeople/app/pages/workspace/chats/gate';
import { useChatNames } from '@busypeople/app/pages/workspace/chats/use-chat-names';
import { UnreadChatsCard } from '@busypeople/app/pages/workspace/home/blocks';
import { ActiveChannelsCard } from '@busypeople/app/pages/workspace/pulse/channels';
import { chatSections } from '@busypeople/lib/chats/list';
import { formatUnread, visibleUnread } from '@busypeople/lib/chats/unread';
import type { ChatsChatOutput as Chat } from '@busypeople/server/client/api';
import { Button } from '@busypeople/ui/components/button';
import useChats from '@busypeople/ui/hooks/chats/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Home, MessageCircle, MessagesSquare, Search } from 'lucide-react';

/** How many recent chats each section shows on small screens. */
const RECENT = 3;

/** One recent chat: its icon, name and unread count (mentions first). */
function RecentChat({ chat, name }: { chat: Chat; name: string }) {
    const { reactionSeqs, unread } = useChats();
    const counts = unread.get(chat.id);
    const shown = counts ? visibleUnread(counts, reactionSeqs.get(chat.id)) : 0;
    const badge = counts?.mentions
        ? `@${formatUnread(counts.mentions)}`
        : shown > 0
          ? formatUnread(shown)
          : null;
    // Its kind's icon, chosen here (not a component made in render).
    const icon = React.createElement(chatIcon(chat, directPeer(chat)), {
        className: cn('shrink-0', 'size-4', 'text-muted-foreground'),
    });
    return (
        <li>
            <Link
                className={cn(
                    'active:bg-accent',
                    'flex',
                    'gap-3',
                    'items-center',
                    'px-3',
                    'py-2.5',
                    'rounded-md',
                )}
                to={`/chats/${chat.id}`}
            >
                {icon}
                <span
                    className={cn(
                        'flex-1',
                        'text-sm',
                        'truncate',
                        badge && 'font-semibold',
                    )}
                >
                    {name}
                </span>
                {badge && (
                    <span
                        className={cn(
                            'bg-primary',
                            'font-medium',
                            'px-1.5',
                            'rounded-full',
                            'text-primary-foreground',
                            'text-xs',
                        )}
                    >
                        {badge}
                    </span>
                )}
            </Link>
        </li>
    );
}

/**
 * The chats' landing page. On small screens, where the menu is folded
 * away, the latest channels, groups and direct chats; elsewhere, what to
 * do from here.
 */
const ChatsHome = () => {
    const { __, __p } = useI18N();
    useCompactPage({
        breadcrumb: [
            { href: '/', icon: Home, label: __('Home') },
            { icon: MessageCircle, label: __p('navigation', 'Chats') },
        ],
        title: __p('navigation', 'Chats'),
    });
    const { chats } = useChats();
    const all = [...chats.values()];
    const name = useChatNames(all);
    const sections = chatSections(all);
    const recent = [
        {
            chats: sections.channels.slice(0, RECENT),
            title: __p('navigation-chats', 'Channels'),
        },
        {
            chats: sections.groups.slice(0, RECENT),
            title: __p('navigation-chats', 'Groups'),
        },
        {
            chats: sections.direct.slice(0, RECENT),
            title: __p('navigation-chats', 'Direct messages'),
        },
    ].filter((s) => s.chats.length > 0);

    const browse = (
        <Button asChild variant="outline">
            <Link to="/chats/directory">
                <Search />
                {__('Browse channels')}
            </Link>
        </Button>
    );

    return (
        <>
            {recent.length > 0 && (
                <div
                    className={cn('flex', 'flex-col', 'gap-6', 'md:hidden')}
                    data-slot="chats-recent"
                >
                    {recent.map((section) => (
                        <section
                            className={cn('flex', 'flex-col', 'gap-1')}
                            key={section.title}
                        >
                            <h2
                                className={cn(
                                    'font-medium',
                                    'px-3',
                                    'text-muted-foreground',
                                    'text-xs',
                                )}
                            >
                                {section.title}
                            </h2>
                            <ul className={cn('flex', 'flex-col')}>
                                {section.chats.map((chat) => (
                                    <RecentChat
                                        chat={chat}
                                        key={chat.id}
                                        name={name(chat)}
                                    />
                                ))}
                            </ul>
                        </section>
                    ))}
                    <div className={cn('flex', 'justify-center')}>{browse}</div>
                </div>
            )}
            <div
                className={cn(
                    'flex-col',
                    'gap-3',
                    'items-center',
                    'p-10',
                    'text-center',

                    recent.length > 0 ? 'hidden' : 'flex',
                    recent.length > 0 && 'md:flex',
                )}
            >
                {/* What waits, and where the team talks: as on Home and
                    Pulse. */}
                <div
                    className={cn(
                        'gap-4',
                        'grid',
                        'lg:grid-cols-2',
                        'max-w-5xl',
                        'mb-6',
                        'text-left',
                        'w-full',
                    )}
                    data-slot="chats-home-cards"
                >
                    <UnreadChatsCard limit={null} />
                    <ActiveChannelsCard />
                </div>
                <MessagesSquare
                    className={cn('size-10', 'text-muted-foreground')}
                />
                <p
                    className={cn(
                        'max-w-sm',
                        'text-muted-foreground',
                        'text-sm',
                    )}
                >
                    {__(
                        'Pick a chat in the menu, or start a new one from there.',
                    )}
                </p>
                {browse}
            </div>
        </>
    );
};

/** The page, unless chats are off in this workspace. */
const GatedChatsHome = () => (
    <ChatsGate>
        <ChatsHome />
    </ChatsGate>
);

export default GatedChatsHome;
