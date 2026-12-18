import type { IChatsValue } from '@busypeople/ui/hooks/chats/context';

export default {
    chats: new Map(),
    clearReaction: () => undefined,
    error: false,
    markRead: () => undefined,
    markThreadRead: () => undefined,
    noteReaction: () => undefined,
    noteReactionSeqs: () => undefined,
    reactions: new Map(),
    reactionSeqs: new Map(),
    ready: false,
    refresh: () => undefined,
    remove: () => undefined,
    unread: new Map(),
    upsert: () => undefined,
    workspaceAdmin: false,
} as IChatsValue;
