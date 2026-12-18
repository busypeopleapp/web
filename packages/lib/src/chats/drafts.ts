import type Storage from '@busypeople/lib/storage/Storage';

/** A draft left untouched this long is forgotten, in seconds. */
export const DRAFT_TTL = 30 * 24 * 60 * 60;

/** Where a draft is: a chat, or one of its threads. */
export interface IDraftPlace {
    chat: string;
    thread?: string;
}

const listeners = new Set<() => void>();

const scope = ({ chat, thread }: IDraftPlace) =>
    thread ? `${chat}:${thread}` : chat;

const indexKey = (userId: string) => `chat-drafts:${userId}`;

/** The storage key of the user's draft in a chat or thread. */
export function draftKey(userId: string, place: IDraftPlace): string {
    return `chat-draft:${userId}:${scope(place)}`;
}

/** The places the index lists, read back safely. */
function readIndex(storage: Storage, userId: string): string[] {
    const value = storage.get<unknown>(indexKey(userId));
    return Array.isArray(value)
        ? value.filter((v): v is string => typeof v === 'string')
        : [];
}

/**
 * Notes whether the user has a draft in a chat or thread, for the chats
 * listed elsewhere (the sidebar) to show it. Listeners hear of a change.
 */
export function noteDraft(
    storage: Storage,
    userId: string,
    place: IDraftPlace,
    has: boolean,
): void {
    const index = readIndex(storage, userId);
    const at = scope(place);
    if (index.includes(at) === has) return;
    const next = has ? [...index, at] : index.filter((s) => s !== at);
    if (next.length) {
        storage.set(indexKey(userId), next, DRAFT_TTL);
    } else {
        storage.delete(indexKey(userId));
    }
    for (const listener of listeners) listener();
}

/**
 * The chats where the user has a draft (in the chat or one of its
 * threads); drafts since forgotten (expired) left out.
 */
export function draftChats(storage: Storage, userId: string): Set<string> {
    const chats = new Set<string>();
    for (const at of readIndex(storage, userId)) {
        const [chat, thread] = at.split(':');
        if (chat && storage.exists(draftKey(userId, { chat, thread }))) {
            chats.add(chat);
        }
    }
    return chats;
}

/** Calls `listener` on each draft noted or dropped; returns the unsubscribe. */
export function onDraftsChange(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}
