import * as React from 'react';

import { DirectPeerAvatar } from '@busypeople/app/pages/workspace/chats/direct-peer-avatar';
import { isDefaultChannel } from '@busypeople/lib/chats/list';
import type { ChatsChatOutput as Chat } from '@busypeople/server/client/api';
import { PresenceDot } from '@busypeople/ui/components/presence-dot';
import { cn } from '@busypeople/ui/lib/utils';

import {
    Hash,
    Lock,
    LockKeyhole,
    Megaphone,
    MessageSquareText,
    User,
    Users,
} from 'lucide-react';

type Icon = React.ComponentType<React.SVGProps<SVGSVGElement>>;

/** Icons of direct chats, by person: made once, so they don't remount. */
const directIcons = new Map<string, Icon>();

// The person (their picture, or initials), with their presence in the corner.
function directIcon(peer: string): Icon {
    let icon = directIcons.get(peer);
    if (!icon) {
        icon = function DirectIcon(props: React.SVGProps<SVGSVGElement>) {
            return React.createElement(
                'span',
                { className: cn('inline-flex', 'relative', 'shrink-0') },
                React.createElement(DirectPeerAvatar, {
                    className: props.className,
                    peer,
                }),
                React.createElement(PresenceDot, {
                    className: cn(
                        '-bottom-1',
                        '-right-1',
                        'absolute',
                        'border',
                        'size-2',
                    ),
                    user: peer,
                }),
            );
        };
        directIcons.set(peer, icon);
    }
    return icon;
}

/**
 * A chat's icon: by kind, a lock for closed channels, a megaphone for the
 * workspace's default channel (everyone's in it); for a direct chat with
 * `peer`, their presence too.
 */
export function chatIcon(
    chat: Pick<Chat, 'kind' | 'visibility'> & { is_default?: boolean },
    peer?: string,
): Icon {
    if (isDefaultChannel(chat)) return Megaphone;
    switch (chat.kind) {
        // Direct chats and groups are always end-to-end encrypted; a
        // channel may be (private), apart from closed ones.
        case 'channel':
            return chat.visibility === 'public'
                ? Hash
                : chat.visibility === 'private'
                  ? LockKeyhole
                  : Lock;
        case 'group':
            return Users;
        case 'direct':
            return peer ? directIcon(peer) : User;
        default:
            return MessageSquareText;
    }
}

/**
 * The user a direct chat is with: its `peer`, or for a workspace admin
 * who isn't a member, the first of its members.
 */
export function directPeer(chat: Chat): string | undefined {
    // Null: the other member's data was erased, a former member.
    if (chat.peer === null) return undefined;
    return chat.peer ?? chat.members?.[0] ?? undefined;
}
