/** A chat's read state and unread counts, as `GET /chats/sync` lists it. */
export interface IChatUnread {
    chat: string;
    /**
     * Private chats: a digest of its members and their encryption devices,
     * which changes with them (see the private chats' reconcile).
     */
    devices?: string;
    last_read_seq: number;
    last_seq: number;
    /** Unread messages mentioning the user, `@channel` or `@here`. */
    mentions: number;
    /** Followed threads with unread replies. */
    threads: number;
    /** Unread main-timeline messages by others. */
    unread: number;
    /**
     * The root message of the followed thread with the most recent unread
     * reply; null when `threads` is 0.
     */
    unread_thread?: null | string;
}

/** What a message needs to count as unread. */
export interface IUnreadMessage {
    author?: null | string;
    deleted_at?: null | string;
    kind: string;
    mention_channel?: boolean;
    mention_here?: boolean;
    mentions?: null | string[];
    seq: number;
    thread_root?: null | string;
}

/**
 * The server stops counting at this: a count that reached it is shown as
 * "99+".
 */
const UNREAD_CAP = 100;

/** A count as shown on a badge: "99+" from {@link UNREAD_CAP}. */
export function formatUnread(count: number): string {
    return count >= UNREAD_CAP ? '99+' : String(count);
}

/**
 * The read state after a change, and whether it can no longer be worked
 * out locally: `stale` asks to fetch `GET /chats/sync` again.
 */
export interface IUnreadUpdate {
    stale: boolean;
    unread: IChatUnread;
}

const cap = (n: number) => Math.min(n, UNREAD_CAP);

/**
 * Counts a new message: by the user, it moves their read position (sending
 * marks read); by someone else, after the read position, it adds an unread
 * message and maybe a mention. Thread replies change followed threads the
 * client does not know of: stale.
 */
export function applyMessageCreated(
    state: IChatUnread,
    message: IUnreadMessage,
    me: string,
): IUnreadUpdate {
    const unread = {
        ...state,
        last_seq: Math.max(state.last_seq, message.seq),
    };
    if (message.thread_root) {
        return { stale: message.author !== me, unread };
    }
    if (message.author === me) {
        unread.last_read_seq = Math.max(unread.last_read_seq, message.seq);
        return { stale: false, unread };
    }
    if (
        message.kind === 'system' ||
        message.deleted_at ||
        message.seq <= state.last_read_seq
    ) {
        return { stale: false, unread };
    }
    unread.unread = cap(unread.unread + 1);
    if (
        message.mention_channel ||
        message.mention_here ||
        message.mentions?.includes(me)
    ) {
        unread.mentions = cap(unread.mentions + 1);
    }
    return { stale: false, unread };
}

/**
 * Counts a deleted message: one by someone else after the read position
 * may have been counted, so the counts are stale.
 */
export function applyMessageDeleted(
    state: IChatUnread,
    message: IUnreadMessage,
    me: string,
): IUnreadUpdate {
    return {
        stale: message.author !== me && message.seq > state.last_read_seq,
        unread: state,
    };
}

/**
 * Moves the read position forward (never back): read up to the last seq
 * clears the counts; short of it, what's left is unknown, so stale.
 */
export function applyRead(state: IChatUnread, seq: number): IUnreadUpdate {
    if (seq <= state.last_read_seq) {
        return { stale: false, unread: state };
    }
    if (seq >= state.last_seq) {
        return {
            stale: false,
            unread: {
                ...state,
                last_read_seq: seq,
                last_seq: seq,
                mentions: 0,
                unread: 0,
            },
        };
    }
    return { stale: true, unread: { ...state, last_read_seq: seq } };
}

/**
 * Whether a chat is muted for the user: notifications off, or muted until
 * turned back on, or until a time not reached yet. Muted chats show no
 * unread badge.
 */
export function isMuted(
    membership:
        | null
        | undefined
        | { muted?: boolean; muted_until?: null | string; notify: string },
    now: Date = new Date(),
): boolean {
    if (!membership) return false;
    if (membership.notify === 'none') return true;
    if (!membership.muted) return false;
    return (
        !membership.muted_until ||
        new Date(membership.muted_until).getTime() > now.getTime()
    );
}

/**
 * The unread messages to show: in a private chat, the server counts the
 * messages that only carry a reaction (`reactions`, their seqs, found on
 * decrypting them), which aren't new messages.
 */
export function visibleUnread(
    state: IChatUnread,
    reactions?: ReadonlySet<number>,
): number {
    if (!reactions?.size) return state.unread;
    let hidden = 0;
    for (const seq of reactions) {
        if (seq > state.last_read_seq && seq <= state.last_seq) hidden++;
    }
    return Math.max(0, state.unread - hidden);
}
