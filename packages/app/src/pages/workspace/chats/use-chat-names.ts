import { directPeer } from '@busypeople/app/pages/workspace/chats/chat-name';
import { isSelfChat } from '@busypeople/lib/chats/list';
import type { ChatsChatOutput as Chat } from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import {
    useMemberDisplayName,
    useMemberName,
    useMembers,
} from '@busypeople/ui/hooks/members/use-member';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/**
 * Names these chats as the list shows them: a direct chat by the other
 * person ("<name> (you)" with oneself) (looked up in the workspace's members), a group without a name
 * by its size, the others by their name.
 */
export function useChatNames(chats: Chat[]): (chat: Chat) => string {
    const { __, __n } = useI18N();
    const memberDisplayName = useMemberDisplayName();
    const memberName = useMemberName();
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const peers = chats
        .filter((c) => c.kind === 'direct')
        .map(directPeer)
        .filter((id): id is string => !!id);
    const members = useMembers(api, workspace?.id, peers);

    return (chat) => {
        if (chat.kind === 'direct') {
            const peer = directPeer(chat);
            const member = peer ? members[peer] : null;
            // With oneself: notes to self.
            if (member && isSelfChat(chat)) {
                return __('%s (you)', memberDisplayName(member));
            }
            if (member) return memberDisplayName(member);
            // No peer left, or one erased: a former member.
            return peer ? memberName(member) : __('Former member');
        }
        if (chat.name) return chat.name;
        if (chat.kind === 'group') {
            return __n(
                'Group of %d person',
                'Group of %d people',
                chat.members_count,
                chat.members_count,
            );
        }
        return __('Untitled chat');
    };
}
