import type { IChatEvent } from '@busypeople/lib/chats/sync';
import { isMuted } from '@busypeople/lib/chats/unread';
import type {
    ChatsChatOutput as Chat,
    ChatsChatOutputMembership as Membership,
} from '@busypeople/server/client/api';

/** The chats of the list, by id. */
export type ChatList = ReadonlyMap<string, Chat>;

/** What a chat event does to the list. */
export interface IChatListUpdate {
    chats: ChatList;
    /**
     * The chat must be read again (`GET /chats/{id}`): the event doesn't
     * carry enough (a new chat, my role changed…).
     */
    refetch?: string;
}

/** Chats, most recently active first, then the newest. */
export function sortChats(chats: Iterable<Chat>): Chat[] {
    const activity = (c: Chat) => c.last_message_at ?? c.created_at;
    return [...chats].sort((a, b) => activity(b).localeCompare(activity(a)));
}

/** The chat list's sections, each sorted by activity. */
export interface IChatSections {
    archived: Chat[];
    channels: Chat[];
    direct: Chat[];
    groups: Chat[];
    /** Muted chats, whatever their kind (archived ones stay archived). */
    muted: Chat[];
    topics: Chat[];
}

/**
 * The user's chat with themself: a direct chat whose other person is the
 * reader (notes to self).
 */
export function isSelfChat(
    chat: Pick<Chat, 'kind' | 'membership' | 'peer'>,
): boolean {
    return (
        chat.kind === 'direct' &&
        !!chat.peer &&
        chat.peer === chat.membership?.user
    );
}

/**
 * The workspace's default channel ("General" until renamed): public, with
 * every member, never left nor hidden, whatever its name.
 */
export function isDefaultChannel(chat: {
    is_default?: boolean | null;
}): boolean {
    return chat.is_default === true;
}

/**
 * A topic whose task was deleted: kept archived, for its members to read,
 * but nothing to go to any more (a completed or archived task only closes
 * its topic).
 */
export function isOrphanTopic(chat: Pick<Chat, 'kind' | 'state'>): boolean {
    return chat.kind === 'topic' && chat.state === 'archived';
}

/**
 * Splits chats into the list's sections; archived ones go apart, then muted
 * ones. The default channel always comes first among the channels, muted
 * or not.
 */
export function chatSections(chats: Iterable<Chat>): IChatSections {
    const sections: IChatSections = {
        archived: [],
        channels: [],
        direct: [],
        groups: [],
        muted: [],
        topics: [],
    };
    for (const chat of sortChats(chats)) {
        if (isDefaultChannel(chat)) sections.channels.unshift(chat);
        else if (chat.state === 'archived') sections.archived.push(chat);
        else if (isMuted(chat.membership)) sections.muted.push(chat);
        else if (chat.kind === 'channel') sections.channels.push(chat);
        else if (chat.kind === 'group') sections.groups.push(chat);
        else if (chat.kind === 'direct') sections.direct.push(chat);
        else sections.topics.push(chat);
    }
    return sections;
}

const CHAT_FIELDS = [
    'description',
    'kind',
    'members_can_invite',
    'name',
    'state',
    'visibility',
] as const;

/**
 * Applies a chat event (`chat.event` frame of `chat`) to the list of the
 * user `me`. Message events only move the chat's activity: unread counts
 * are kept apart (see `unread.ts`).
 */
export function applyChatListEvent(
    list: ChatList,
    chatId: string,
    event: IChatEvent,
    me: string,
): IChatListUpdate {
    const chat = list.get(chatId);
    const data = (event.data ?? {}) as Record<string, unknown>;
    const users = Array.isArray(data.users) ? (data.users as string[]) : [];
    const next = new Map(list);

    switch (event.type) {
        case 'chat.created':
            return chat ? { chats: list } : { chats: list, refetch: chatId };
        case 'chat.deleted':
            next.delete(chatId);
            return { chats: next };
        case 'member.left':
            if (users.includes(me)) {
                next.delete(chatId);
                return { chats: next };
            }
            break;
        case 'member.joined':
            if (users.includes(me) && !chat?.membership) {
                return { chats: list, refetch: chatId };
            }
            break;
        case 'member.updated':
            if (!chat) break;
            // My own Member, after a prefs change on another device.
            if (data.user === me && typeof data.notify === 'string') {
                // The default channel can't be hidden.
                if (data.hidden === true && !isDefaultChannel(chat)) {
                    next.delete(chatId);
                    return { chats: next };
                }
                // The Member leaves `muted_until` out when the mute has no end.
                next.set(chatId, {
                    ...chat,
                    membership: {
                        ...chat.membership,
                        muted_until: null,
                        ...data,
                    } as Membership,
                });
                return { chats: next };
            }
            // My role, or my pending state, changed.
            if (users.includes(me)) {
                return { chats: list, refetch: chatId };
            }
            break;
        case 'mls.commit': {
            // A private chat's group moved on (`epoch` is the one it was
            // made at); it may have added me, no longer pending then.
            const confirmed = Array.isArray(data.confirmed)
                ? (data.confirmed as string[])
                : [];
            if (confirmed.includes(me)) {
                return { chats: list, refetch: chatId };
            }
            // Only in the group's generation (a stale one's moves nothing).
            const generation =
                typeof data.generation === 'number' ? data.generation : 0;
            if (
                chat &&
                typeof data.epoch === 'number' &&
                generation === (chat.mls_generation ?? 0)
            ) {
                next.set(chatId, {
                    ...chat,
                    mls_epoch: Math.max(chat.mls_epoch ?? 0, data.epoch + 1),
                });
                return { chats: next };
            }
            break;
        }
        case 'mls.reset': {
            // Its group restarted (nobody was left to add devices): a new
            // generation at epoch 0, not started yet; read again (who is
            // pending changed).
            if (chat && typeof data.generation === 'number') {
                next.set(chatId, {
                    ...chat,
                    mls_epoch: 0,
                    mls_generation: data.generation,
                });
                return { chats: next, refetch: chatId };
            }
            break;
        }
    }

    if (!chat) {
        // A hidden chat (left out of the list) shows again on new activity.
        return event.type === 'message.created' && !data.thread_root
            ? { chats: list, refetch: chatId }
            : { chats: list };
    }
    let updated: Chat = chat;
    if (event.type === 'chat.updated') {
        updated = { ...updated };
        for (const field of CHAT_FIELDS) {
            if (field in data) {
                (updated as unknown as Record<string, unknown>)[field] =
                    data[field];
            }
        }
    } else if (event.type === 'member.joined') {
        updated = {
            ...updated,
            members_count: updated.members_count + users.length,
        };
    } else if (event.type === 'member.left') {
        updated = {
            ...updated,
            members_count: Math.max(0, updated.members_count - users.length),
        };
    } else if (event.type === 'message.created' && !data.thread_root) {
        updated = {
            ...updated,
            last_message_at:
                (data.created_at as string | undefined) ??
                updated.last_message_at,
            messages_count: updated.messages_count + 1,
        };
    }
    if (event.seq !== undefined && event.seq > updated.last_seq) {
        updated = { ...updated, last_seq: event.seq };
    }
    if (updated === chat) return { chats: list };
    next.set(chatId, updated);
    return { chats: next };
}
