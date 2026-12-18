import type { IChatEvent } from '@busypeople/lib/chats/sync';
import type { IPrivateFile } from '@busypeople/lib/e2ee/files';
import { getServiceErrorCode } from '@busypeople/lib/error/service.error';
import type { ChatsMessageOutput as Message } from '@busypeople/server/client/api';

import { v7 as uuidv7 } from 'uuid';

/** A message sent from here, shown until the server has it. */
export interface IPendingMessage {
    body: string;
    /** When it was first sent (ISO 8601). */
    created_at: string;
    /** Why the last try failed; absent while sending. */
    failure?: SendFailure;
    /** Ids of its files, in order (uploaded already). */
    files?: string[];
    /** Its id, the idempotency key of `POST /chats/{id}/messages`. */
    id: string;
    /** In a private chat, its files as its ciphertext carries them. */
    private_files?: IPrivateFile[];
    /** The message it quotes. */
    reply_to?: string;
    status: 'failed' | 'sending';
    /** A voice message: its length and waveform (its file in `files`). */
    voice?: { duration_ms: number; waveform?: number[] };
}

/**
 * Why sending a message failed:
 * - `network`: no answer; retrying with the same id is safe.
 * - `quota`: the workspace's message quota is reached.
 * - `read-only`: the chat can't be written to anymore.
 * - `refused`: the server refused it (a stale id, a body too long…).
 */
export type SendFailure = 'network' | 'quota' | 'read-only' | 'refused';

/**
 * A timeline as loaded, and what the user is sending in it: a chat's main
 * timeline (`thread` absent), or the replies of one thread.
 */
export interface ITimeline {
    /**
     * Thread roots the user replied to since it was loaded: followed,
     * though their messages don't say so.
     */
    following?: string[];
    /** Its messages, by seq: main-timeline ones, or the thread's replies. */
    messages: Message[];
    /** The latest message is loaded: new ones go at the end. */
    newerDone: boolean;
    /** The first message is loaded. */
    olderDone: boolean;
    /** Messages sent from here, oldest first, until the server has them. */
    pending: IPendingMessage[];
    /** The root of the thread whose replies these are. */
    thread?: string;
}

/** Which page of messages was loaded. */
export type PageDirection = 'around' | 'latest' | 'newer' | 'older';

/** Ids older than this are refused (5 minutes), with a margin. */
const ID_MAX_AGE_MS = 4 * 60_000;

export const emptyTimeline: ITimeline = {
    messages: [],
    newerDone: false,
    olderDone: false,
    pending: [],
};

/** An empty timeline of a thread's replies. */
export function threadTimeline(root: string): ITimeline {
    return { ...emptyTimeline, thread: root };
}

/** Highest seq among the loaded messages (0 when none). */
export function latestSeq(timeline: ITimeline): number {
    return timeline.messages.at(-1)?.seq ?? 0;
}

/**
 * Adds a page of messages (oldest first). The latest page, or a newer page
 * shorter than `limit`, reaches the latest message; the latest or an older
 * page shorter than `limit` reaches the first one.
 */
export function withPage(
    timeline: ITimeline,
    page: Message[],
    options: { direction: PageDirection; limit: number },
): ITimeline {
    let next = merge(
        timeline,
        page.filter((m) => belongs(timeline, m)),
    );
    const short = page.length < options.limit;
    if (
        options.direction === 'latest' ||
        (options.direction === 'newer' && short)
    ) {
        next = { ...next, newerDone: true };
    }
    if (
        short &&
        (options.direction === 'older' || options.direction === 'latest')
    ) {
        next = { ...next, olderDone: true };
    }
    return next;
}

/**
 * Applies a chat event, in seq order: messages created (at the end once
 * the latest is loaded), edited and deleted, reactions, pins and polls
 * (votes, options added, closing), threads read.
 * In the main timeline, a thread reply only updates its root: its count,
 * and the user's unread replies (`me`) when they follow it. A reply the
 * root already counts (not after its `thread_last_reply_at`: a catch-up
 * replaying events after the latest top-level message, or the same event
 * twice) changes neither.
 */
export function applyTimelineEvent(
    timeline: ITimeline,
    event: IChatEvent,
    me?: string,
): ITimeline {
    const data = (event.data ?? {}) as Record<string, unknown>;
    switch (event.type) {
        case 'message.created': {
            const message = data as unknown as Message;
            if (belongs(timeline, message)) {
                return timeline.newerDone
                    ? merge(timeline, [message])
                    : timeline;
            }
            if (!timeline.thread && message.thread_root) {
                const rootId = message.thread_root;
                const mine = !!me && message.author === me;
                const next = updateMessage(timeline, rootId, (root) =>
                    countedAlready(root, message)
                        ? root
                        : {
                              ...root,
                              thread_last_reply_at: message.created_at,
                              thread_replies_count:
                                  (root.thread_replies_count ?? 0) + 1,
                              unread_replies: mine
                                  ? 0
                                  : follows(timeline, root, message, me)
                                    ? Math.min(
                                          (root.unread_replies ?? 0) + 1,
                                          UNREAD_REPLIES_CAP,
                                      )
                                    : root.unread_replies,
                          },
                );
                // Replying follows the thread, and reads it up to there.
                return mine && !next.following?.includes(rootId)
                    ? {
                          ...next,
                          following: [...(next.following ?? []), rootId],
                      }
                    : next;
            }
            return timeline;
        }
        case 'message.deleted':
        case 'message.updated': {
            const message = data as unknown as Message;
            return updateMessage(timeline, message.id, () => message);
        }
        case 'message.pinned':
        case 'message.unpinned':
            return updateMessage(timeline, String(data.message), (m) => ({
                ...m,
                pinned: event.type === 'message.pinned',
            }));
        case 'poll.closed':
        case 'poll.option_added':
        case 'poll.voted':
            return updateMessage(timeline, String(data.message), (m) =>
                withPollCounts(
                    withPollOption(
                        m,
                        data.option as
                            undefined | { index: number; text: string },
                    ),
                    Array.isArray(data.counts) ? (data.counts as number[]) : [],
                    event.type === 'poll.closed',
                ),
            );
        // The user read a thread they follow (here or elsewhere).
        case 'thread.read':
            return updateMessage(timeline, String(data.root), (root) =>
                root.unread_replies ? { ...root, unread_replies: 0 } : root,
            );
        case 'reaction.added':
        case 'reaction.removed':
            return updateMessage(timeline, String(data.message), (m) =>
                withReaction(
                    m,
                    String(data.emoji),
                    String(data.user),
                    event.type === 'reaction.added',
                ),
            );
    }
    return timeline;
}

/**
 * Whether a thread's root already counts a reply: the reply is not after
 * the root's last one (the server counted it when it sent the root, or it
 * was applied already).
 */
function countedAlready(root: Message, reply: Message): boolean {
    if (!root.thread_last_reply_at) return false;
    return (
        new Date(reply.created_at).getTime() <=
        new Date(root.thread_last_reply_at).getTime()
    );
}

/** Most unread replies counted on a thread, as the server does. */
const UNREAD_REPLIES_CAP = 100;

/**
 * Whether the user follows a thread, as far as known here: they wrote its
 * first message, are mentioned in a reply, replied since it was loaded, or
 * it has unread replies already. (Replying before it was loaded, with
 * everything read since, is not known.)
 */
function follows(
    timeline: ITimeline,
    root: Message,
    reply: Message,
    me: string | undefined,
): boolean {
    if (!me) return false;
    return (
        root.author === me ||
        !!reply.mentions?.includes(me) ||
        (root.unread_replies ?? 0) > 0 ||
        !!timeline.following?.includes(root.id)
    );
}

/**
 * Replaces a message by a newer copy of it (read again, or returned by an
 * action), if loaded.
 */
export function withMessage(timeline: ITimeline, message: Message): ITimeline {
    return updateMessage(timeline, message.id, () => message);
}

/** Shows a message being sent. */
export function withSending(
    timeline: ITimeline,
    message: Omit<IPendingMessage, 'failure' | 'status'>,
): ITimeline {
    return {
        ...timeline,
        pending: [
            ...timeline.pending.filter((p) => p.id !== message.id),
            { ...message, status: 'sending' },
        ],
    };
}

/** Marks a message being sent as failed. */
export function withFailure(
    timeline: ITimeline,
    id: string,
    failure: SendFailure,
): ITimeline {
    return {
        ...timeline,
        pending: timeline.pending.map((p) =>
            p.id === id ? { ...p, failure, status: 'failed' } : p,
        ),
    };
}

/** Drops a message that failed to send. */
export function withoutPending(timeline: ITimeline, id: string): ITimeline {
    return {
        ...timeline,
        pending: timeline.pending.filter((p) => p.id !== id),
    };
}

/** Tells why `POST /chats/{id}/messages` failed. */
export function sendFailure(error: unknown): SendFailure {
    const status = (error as { response?: { status?: number } } | null)
        ?.response?.status;
    if (status === undefined) return 'network';
    if (getServiceErrorCode(error) === 'PlanQuota') return 'quota';
    if (status === 403 || status === 409) return 'read-only';
    if (status >= 500 || status === 408 || status === 429) return 'network';
    return 'refused';
}

/**
 * The id to send a failed message again with: the same after a network
 * error while still recent enough (the server returns the stored message
 * if it got it), else a new one.
 */
export function retryId(
    message: IPendingMessage,
    now: Date = new Date(),
): string {
    const age = now.getTime() - new Date(message.created_at).getTime();
    if (message.failure === 'network' && age < ID_MAX_AGE_MS) {
        return message.id;
    }
    return newMessageId();
}

/** A new message id (UUIDv7). */
export function newMessageId(): string {
    return uuidv7();
}

// Whether a message goes in this timeline: a reply of its thread, or a
// main-timeline message.
function belongs(timeline: ITimeline, message: Message): boolean {
    return timeline.thread
        ? message.thread_root === timeline.thread
        : !message.thread_root;
}

// Adds messages, replacing those already there, and drops the pending
// messages the server now has.
/**
 * The timeline without unread thread replies: every followed thread read,
 * as `GET /chats/sync` says when its `threads` count is 0.
 */
export function withoutUnreadReplies(timeline: ITimeline): ITimeline {
    if (!timeline.messages.some((m) => (m.unread_replies ?? 0) > 0)) {
        return timeline;
    }
    return {
        ...timeline,
        messages: timeline.messages.map((m) =>
            (m.unread_replies ?? 0) > 0 ? { ...m, unread_replies: 0 } : m,
        ),
    };
}

function merge(timeline: ITimeline, messages: Message[]): ITimeline {
    if (messages.length === 0) return timeline;
    const byId = new Map(timeline.messages.map((m) => [m.id, m]));
    for (const message of messages) byId.set(message.id, message);
    const ids = new Set(messages.map((m) => m.id));
    const pending = timeline.pending.filter((p) => !ids.has(p.id));
    return {
        ...timeline,
        messages: [...byId.values()].sort((a, b) => a.seq - b.seq),
        pending:
            pending.length === timeline.pending.length
                ? timeline.pending
                : pending,
    };
}

function updateMessage(
    timeline: ITimeline,
    id: string,
    update: (message: Message) => Message,
): ITimeline {
    const index = timeline.messages.findIndex((m) => m.id === id);
    if (index < 0) return timeline;
    const messages = [...timeline.messages];
    messages[index] = update(messages[index]);
    return { ...timeline, messages };
}

// An option added to an open poll, at its index (once).
function withPollOption(
    message: Message,
    option: undefined | { index: number; text: string },
): Message {
    const poll = message.poll;
    if (!poll || !option || option.index < poll.options.length) return message;
    return {
        ...message,
        poll: {
            ...poll,
            options: [...poll.options, { text: option.text, votes: 0 }],
        },
    };
}

function withPollCounts(
    message: Message,
    counts: number[],
    closed: boolean,
): Message {
    if (!message.poll) return message;
    return {
        ...message,
        poll: {
            ...message.poll,
            closed: message.poll.closed || closed,
            closed_at:
                message.poll.closed_at ??
                (closed ? new Date().toISOString() : null),
            options: message.poll.options.map((option, index) => ({
                ...option,
                votes: counts[index] ?? option.votes,
            })),
        },
    };
}

function withReaction(
    message: Message,
    emoji: string,
    user: string,
    added: boolean,
): Message {
    const reactions = [...(message.reactions ?? [])];
    const index = reactions.findIndex((r) => r.emoji === emoji);
    if (added) {
        if (index < 0) {
            reactions.push({ emoji, users: [user] });
        } else if (!reactions[index].users.includes(user)) {
            reactions[index] = {
                emoji,
                users: [...reactions[index].users, user],
            };
        }
    } else if (index >= 0) {
        const users = reactions[index].users.filter((u) => u !== user);
        if (users.length > 0) {
            reactions[index] = { emoji, users };
        } else {
            reactions.splice(index, 1);
        }
    }
    return { ...message, reactions };
}

/**
 * A message as it reads once its author's data was erased from the
 * workspace: no author (a former member), deleted, empty. Its thread and
 * the replies under it stay.
 */
function erasedMessage(message: Message, at: string): Message {
    return {
        ...message,
        author: null,
        body: '',
        ciphertext: undefined,
        deleted_at: message.deleted_at ?? at,
        files: [],
        mention_channel: false,
        mention_here: false,
        mentions: [],
        payload: undefined,
        pinned: false,
        poll: null,
        reactions: [],
    };
}

/**
 * The timeline once `user`'s data was erased from the workspace (the
 * `workspace.member_erased` frame): their messages a former member's,
 * deleted and empty, and their mentions gone from the others'. The same
 * timeline when it has neither.
 *
 * @param timeline - The timeline as loaded.
 * @param user - The former member.
 * @param at - When they were erased (ISO 8601): the messages' deletion.
 */
export function eraseTimelineMember(
    timeline: ITimeline,
    user: string,
    at: string,
): ITimeline {
    let changed = false;
    const messages = timeline.messages.map((message) => {
        if (message.author === user) {
            changed = true;
            return erasedMessage(message, at);
        }
        if (message.mentions?.includes(user)) {
            changed = true;
            return {
                ...message,
                mentions: message.mentions.filter((id) => id !== user),
            };
        }
        return message;
    });
    return changed ? { ...timeline, messages } : timeline;
}
