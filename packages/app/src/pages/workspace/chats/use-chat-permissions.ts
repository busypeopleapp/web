import * as React from 'react';

import {
    chatPermissions,
    type IChatPermissions,
} from '@busypeople/lib/chats/permissions';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';

/**
 * `chatPermissions`, with a read-only workspace taken into account: its
 * chats are read (and public channels previewed), nothing more: no
 * writing, joining, leaving, inviting nor managing.
 */
export function useChatPermissions(): typeof chatPermissions {
    const { readOnly } = useWorkspaceState();
    return React.useCallback(
        (...args: Parameters<typeof chatPermissions>): IChatPermissions => {
            const can = chatPermissions(...args);
            if (!readOnly) return can;
            return {
                ...can,
                archive: false,
                ban: false,
                delete: false,
                everyone: false,
                hide: false,
                invite: false,
                join: false,
                leave: false,
                remove: false,
                rename: false,
                roles: false,
                settings: false,
                write: false,
            };
        },
        [readOnly],
    );
}
