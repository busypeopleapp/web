import * as React from 'react';

import { mentionedIds } from '@busypeople/lib/chats/messages';
import {
    type ChatMention,
    ChatMarkdownText,
} from '@busypeople/ui/components/chat-markdown';
import useAPI from '@busypeople/ui/hooks/api/use';
import useShortcodeEmoji from '@busypeople/ui/hooks/emoji/use-shortcode';
import {
    useMemberName,
    useMembers,
} from '@busypeople/ui/hooks/members/use-member';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

interface IChatExcerptProps {
    /** The message body, in light Markdown with `<@user-id>` mentions. */
    body: string;
}

/**
 * A chat message in short (a quote, a pin): its text as read in the chat,
 * with the names of the people mentioned and its emoji, without its
 * formatting. Inline, with no link nor card: fits in a button.
 */
function ChatExcerpt({ body }: IChatExcerptProps) {
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const members = useMembers(api, workspace?.id, mentionedIds(body));
    const memberName = useMemberName();
    const emoji = useShortcodeEmoji();
    const mention = React.useCallback(
        (m: ChatMention) =>
            'id' in m ? `@${memberName(members[m.id])}` : `@${m.everyone}`,
        [memberName, members],
    );
    return <ChatMarkdownText body={body} emoji={emoji} mention={mention} />;
}

export { ChatExcerpt };
