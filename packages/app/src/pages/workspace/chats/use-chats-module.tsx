import * as React from 'react';
import { useLocation } from 'react-router';

import {
    chatIcon,
    directPeer,
} from '@busypeople/app/pages/workspace/chats/chat-name';
import { loadLastChat } from '@busypeople/app/pages/workspace/chats/last-chat';
import {
    NewChannelDialog,
    NewDirectDialog,
    NewGroupDialog,
} from '@busypeople/app/pages/workspace/chats/new-chat-dialogs';
import { useChatNames } from '@busypeople/app/pages/workspace/chats/use-chat-names';
import { chatSections } from '@busypeople/lib/chats/list';
import {
    chatBadgeCount,
    formatUnread,
    isMuted,
    visibleUnread,
} from '@busypeople/lib/chats/unread';
import type { ChatsChatOutput as Chat } from '@busypeople/server/client/api';
import useCalls from '@busypeople/ui/hooks/calls/use';
import useChats from '@busypeople/ui/hooks/chats/use';
import useChatDrafts from '@busypeople/ui/hooks/chats/use-drafts';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import type { INavItem, INavModule } from '@busypeople/ui/layout/dashboard';

import {
    Ban,
    MessageCircle,
    Phone,
    Plus,
    Search,
    SquarePen,
    Video,
} from 'lucide-react';

type NewChat = 'channel' | 'direct' | 'group' | null;

/**
 * The Chats module of the rail: channels, groups, direct messages and
 * topics with their unread counts (mentions first, "99+" from 100, none
 * when muted), then the archived chats folded away. Also returns the
 * dialogs its "New…" items open, to render next to the dashboard. Chats
 * off (the setting, or the plan): neither.
 */
export function useChatsModule(): {
    dialogs: React.ReactNode;
    module: INavModule | null;
} {
    const { __, __n, __p } = useI18N();
    const { chats, reactions, reactionSeqs, unread, workspaceAdmin } =
        useChats();
    const { enabled, privateEnabled } = useWorkspaceSettings().chats;
    const { ongoing } = useCalls();
    const drafts = useChatDrafts();
    const [creating, setCreating] = React.useState<NewChat>(null);
    // A read-only workspace: no "New…" items, nothing is created.
    const { readOnly } = useWorkspaceState();
    const all = [...chats.values()];
    // Read again on each page: a chat opened since is the one to open.
    useLocation();
    const { workspace } = useWorkspace();
    const name = useChatNames(all);
    const sections = chatSections(all);

    const item = (chat: Chat): INavItem => {
        const counts = unread.get(chat.id);
        const muted = isMuted(chat.membership);
        // Messages only carrying a reaction (private chats) aren't new.
        const shown = counts
            ? visibleUnread(counts, reactionSeqs.get(chat.id))
            : 0;
        let badge: string | undefined;
        let badgeLabel: string | undefined;
        if (counts && !muted && chat.state !== 'archived') {
            if (counts.mentions > 0) {
                badge = `@${formatUnread(counts.mentions)}`;
                badgeLabel = __n(
                    '%d unread mention',
                    '%d unread mentions',
                    counts.mentions,
                    counts.mentions,
                );
            } else if (shown > 0 && chat.membership?.notify !== 'mentions') {
                // Notified of mentions only: its other messages count
                // nowhere, as on the app's icon (`chatBadgeCount`).
                badge = formatUnread(shown);
                badgeLabel = __n(
                    '%d unread message',
                    '%d unread messages',
                    shown,
                    shown,
                );
            }
        }
        // Someone else's reaction since it was opened: its emoji, and a
        // flash when it comes.
        const reaction = reactions.get(chat.id);
        // A call going on in it.
        const call = ongoing.get(chat.id);
        // Unread replies in followed threads.
        const threads =
            !!counts &&
            !muted &&
            chat.state !== 'archived' &&
            counts.threads > 0;
        return {
            badge,
            badgeLabel,
            call: call
                ? call.kind === 'video'
                    ? { icon: Video, label: __('Video call in progress') }
                    : { icon: Phone, label: __('Call in progress') }
                : undefined,
            dot: threads ? __('Unread thread replies') : undefined,
            draft: drafts.has(chat.id) ? __('Unsent draft') : undefined,
            flash: reaction?.at,
            href: `/chats/${chat.id}`,
            icon: chatIcon(chat, directPeer(chat)),
            key: chat.id,
            label: name(chat),
            muted,
            suffix: reaction ? `(${reaction.emoji})` : undefined,
        };
    };

    const channelItems = sections.channels.map(item);
    channelItems.push({
        href: '/chats/directory',
        icon: Search,
        label: __('Browse channels'),
    });
    if (workspaceAdmin && !readOnly) {
        channelItems.push({
            icon: Plus,
            key: 'new-channel',
            label: __('New channel'),
            onClick: () => setCreating('channel'),
        });
    }

    // Direct messages and groups are end-to-end encrypted: none while the
    // workspace turned private chats off, saying so in their place.
    const turnedOff: INavItem = {
        icon: Ban,
        key: 'private-off',
        label: __('Turned off in this workspace'),
    };

    const groupItems = sections.groups.map(item);
    if (!readOnly) {
        groupItems.push(
            privateEnabled
                ? {
                      icon: Plus,
                      key: 'new-group',
                      label: __('New group'),
                      onClick: () => setCreating('group'),
                  }
                : turnedOff,
        );
    }

    const directItems = sections.direct.map(item);
    if (!readOnly) {
        directItems.push(
            privateEnabled
                ? {
                      icon: SquarePen,
                      key: 'new-direct',
                      label: __('New message'),
                      onClick: () => setCreating('direct'),
                  }
                : turnedOff,
        );
    }

    // A dot on the rail icon: something the app's icon counts.
    const dot = all.some((chat) => {
        const counts = unread.get(chat.id);
        return (
            !!counts &&
            chatBadgeCount(counts, chat.membership, {
                archived: chat.state === 'archived',
                reactions: reactionSeqs.get(chat.id),
            }) > 0
        );
    });

    // The chat last opened here, while it's still listed and not
    // archived: the menu opens it again (else its first item).
    const last = workspace ? loadLastChat(workspace.id) : null;
    const lastChat = last ? chats.get(last) : undefined;

    const module: INavModule = {
        // Open on any chat page, listed chat or not.
        activePrefix: '/chats',
        dot,
        href:
            lastChat && lastChat.state !== 'archived'
                ? `/chats/${lastChat.id}`
                : undefined,
        icon: MessageCircle,
        id: 'chats',
        label: __p('navigation', 'Chats'),
        sections: [
            {
                items: [
                    {
                        href: '/chats/search',
                        icon: Search,
                        key: 'search',
                        label: __('Search messages'),
                    },
                ],
            },
            { items: channelItems, title: __p('navigation-chats', 'Channels') },
            { items: groupItems, title: __p('navigation-chats', 'Groups') },
            {
                items: directItems,
                title: __p('navigation-chats', 'Direct messages'),
            },
            ...(sections.topics.length
                ? [
                      {
                          items: sections.topics.map(item),
                          title: __p('navigation-chats', 'Topics'),
                      },
                  ]
                : []),
            // Muted chats, folded away (whatever their kind).
            ...(sections.muted.length
                ? [
                      {
                          collapsible: true,
                          items: sections.muted.map(item),
                          title: __p('navigation-chats', 'Muted'),
                      },
                  ]
                : []),
            ...(sections.archived.length
                ? [
                      {
                          collapsible: true,
                          items: sections.archived.map(item),
                          title: __p('navigation-chats', 'Archived'),
                      },
                  ]
                : []),
        ],
    };

    const close = (open: boolean) => {
        if (!open) setCreating(null);
    };
    const dialogs = (
        <>
            <NewChannelDialog
                open={creating === 'channel'}
                onOpenChange={close}
            />
            <NewGroupDialog open={creating === 'group'} onOpenChange={close} />
            <NewDirectDialog
                open={creating === 'direct'}
                onOpenChange={close}
            />
        </>
    );

    return enabled ? { dialogs, module } : { dialogs: null, module: null };
}
