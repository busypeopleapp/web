import React from 'react';

import type { ChatList } from '@busypeople/lib/chats/list';
import type { IChatUnread } from '@busypeople/lib/chats/unread';
import type { ChatsChatOutput as Chat } from '@busypeople/server/client/api';
import defaultValue from '@busypeople/ui/hooks/chats/default';

export interface IChatsValue {
    /** The user's chats in the workspace, archived ones included. */
    chats: ChatList;
    /** The chat was opened: its reaction is seen. */
    clearReaction: (chat: string) => void;
    /** The last load failed (the list may be stale). */
    error: boolean;
    /**
     * The user read a chat up to a seq (`POST /chats/{id}/read` answered
     * with it): updates its unread counts.
     */
    markRead: (chat: string, seq: number) => void;
    /**
     * The user read a thread (`POST …/threads/{id}/read`): the counts of
     * followed threads, read again (the answer doesn't carry them).
     */
    markThreadRead: () => void;
    /** Someone else reacted in a chat (a private chat's, decrypted). */
    noteReaction: (chat: string, emoji: string) => void;
    /** Messages of a private chat that only carry a reaction. */
    noteReactionSeqs: (chat: string, seqs: number[]) => void;
    /**
     * The latest reaction by someone else, by chat, until the chat is
     * opened: its emoji and when it came (to flash the chat).
     */
    reactions: ReadonlyMap<string, { at: number; emoji: string }>;
    /**
     * In private chats, the seqs of messages that only carry a reaction:
     * the server counts them unread, they aren't (see `visibleUnread`).
     */
    reactionSeqs: ReadonlyMap<string, ReadonlySet<number>>;
    /** The chats were loaded once. */
    ready: boolean;
    /** Reloads the chats and the unread counts. */
    refresh: () => void;
    /** Drops a chat (left, deleted, hidden). */
    remove: (id: string) => void;
    /** Unread counts by chat id. */
    unread: ReadonlyMap<string, IChatUnread>;
    /** Adds or replaces a chat (created, joined, changed). */
    upsert: (chat: Chat) => void;
    /** The user administers the workspace. */
    workspaceAdmin: boolean;
}

const ChatsContext = React.createContext<IChatsValue>(defaultValue);
ChatsContext.displayName = '@busypeople/ui/chats';

export default ChatsContext;

export type { Chat };
