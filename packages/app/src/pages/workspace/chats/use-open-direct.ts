import * as React from 'react';
import { useNavigate } from 'react-router';

import type { ChatsChatOutput as Chat } from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useChats from '@busypeople/ui/hooks/chats/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';

/**
 * Rejects `open` in a read-only workspace when the chat isn't in the
 * user's list: starting one is a change.
 */
export class DirectChatReadOnlyError extends Error {
    constructor() {
        super('read-only workspace: no new direct chat');
        this.name = 'DirectChatReadOnlyError';
    }
}

/**
 * Opens the user's direct chat with someone: the one in their list at
 * once, else the server's (created the first time, shown again if hidden).
 * `open` rejects when it can't (see `privateFailure`: direct chats are
 * end-to-end encrypted, one per pair).
 */
export function useOpenDirect(): {
    busy: boolean;
    /**
     * With `replace`, the chat takes the current page's place; `search`
     * goes with its address (`?call=audio`).
     */
    open: (
        userId: string,
        options?: { replace?: boolean; search?: string },
    ) => Promise<void>;
} {
    const { chats, upsert } = useChats();
    const { chats: api } = useAPI();
    const { workspace } = useWorkspace();
    const { readOnly } = useWorkspaceState();
    const navigate = useNavigate();
    const [busy, setBusy] = React.useState(false);

    const open = async (
        userId: string,
        options?: { replace?: boolean; search?: string },
    ) => {
        const search = options?.search ?? '';
        const known = [...chats.values()].find(
            (c) => c.kind === 'direct' && c.peer === userId,
        );
        if (known) {
            navigate(`/chats/${known.id}${search}`, {
                replace: options?.replace,
            });
            return;
        }
        if (!workspace) return;
        if (readOnly) throw new DirectChatReadOnlyError();
        setBusy(true);
        try {
            const res = await api.chatsDirectPost(workspace.id, {
                user: userId,
            });
            const chat = res.data as Chat;
            upsert(chat);
            navigate(`/chats/${chat.id}${search}`, {
                replace: options?.replace,
            });
        } finally {
            setBusy(false);
        }
    };

    return { busy, open };
}
