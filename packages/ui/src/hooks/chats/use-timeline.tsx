import React from 'react';

import type { ISealedReaction } from '@busypeople/lib/chats/reactions';
import {
    ChatEventsGoneError,
    ChatTimelineSync,
    type IChatEvent,
} from '@busypeople/lib/chats/sync';
import {
    applyTimelineEvent,
    emptyTimeline,
    eraseTimelineMember,
    type ITimeline,
    latestSeq,
    newMessageId,
    retryId,
    sendFailure,
    threadTimeline,
    withFailure,
    withMessage,
    withoutPending,
    withoutUnreadReplies,
    withPage,
    withSending,
} from '@busypeople/lib/chats/timeline';
import type { IPrivateFile } from '@busypeople/lib/e2ee/files';
import { describeError } from '@busypeople/lib/error/describe';
import type {
    ChatsMessageOutput as Message,
    ChatsPostMessageInputPoll,
} from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useChats from '@busypeople/ui/hooks/chats/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { useMemberErased } from '@busypeople/ui/hooks/members/use-member';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/** Messages per page. */
const PAGE_SIZE = 50;
/** Thread replies per page, and pages loaded at most on opening. */
const THREAD_PAGE_SIZE = 200;
const THREAD_PAGES = 5;
/** Poll changes in a row ask once to read the poll again. */
const POLL_REFRESH_MS = 500;
/** Timelines kept for chats opened lately, and messages kept of each. */
const CACHE_TIMELINES = 20;
const CACHE_MESSAGES = 100;

interface ICachedTimeline {
    root: ITimeline;
    timeline: ITimeline;
}

/**
 * The latest messages of the chats (and threads) opened lately, by
 * workspace, chat and thread: opening one again shows them at once, then
 * catches up through the chat's events.
 */
const cache = new Map<string, ICachedTimeline>();

function cacheKey(workspace: string, chat: string, thread?: string): string {
    return `${workspace}|${chat}|${thread ?? ''}`;
}

// Keeps the latest messages of a timeline (none being sent), the most
// recently opened last; the oldest go past the limit.
function remember(key: string, entry: ICachedTimeline) {
    const { messages } = entry.timeline;
    const kept = messages.slice(-CACHE_MESSAGES);
    cache.delete(key);
    cache.set(key, {
        root: entry.root,
        timeline: {
            ...entry.timeline,
            messages: kept,
            olderDone:
                entry.timeline.olderDone && kept.length === messages.length,
            pending: [],
        },
    });
    while (cache.size > CACHE_TIMELINES) {
        cache.delete(cache.keys().next().value!);
    }
}
/**
 * Applies an event without a seq (a thread read here or elsewhere) to the
 * kept timelines of its chat: opening one catches up the events with a seq
 * only, so these would be missed while it is not shown.
 */
export function applyToKeptTimelines(
    workspace: string,
    chat: string,
    event: IChatEvent,
    me?: string,
) {
    // Those with a seq are caught up; read positions come with 0 or none.
    if (event.seq) return;
    const prefix = cacheKey(workspace, chat);
    for (const [key, entry] of cache) {
        if (!key.startsWith(prefix)) continue;
        cache.set(key, {
            root: applyTimelineEvent(entry.root, event, me),
            timeline: applyTimelineEvent(entry.timeline, event, me),
        });
    }
}

/** On opening, pages loaded at most to reach the first unread message. */
const UNREAD_PAGES = 4;
/** Without realtime, asks for the open chat's changes this often. */
const POLL_INTERVAL_MS = 5_000;
/** The read position is sent at most this often. */
const READ_INTERVAL_MS = 1_000;
/** The "New messages" line goes this long after what follows it was seen. */
const NEW_LINE_MS = 5_000;

/** What a message carries besides its text. */
export interface IOutgoing {
    /** An edit of the message (its new text), not a new one. */
    editing?: boolean;
    /** Ids of its files, in order, uploaded already. */
    files?: string[];
    /** In a private chat, its files as its ciphertext carries them. */
    privateFiles?: IPrivateFile[];
    /** In a private chat: only a reaction to another message. */
    reaction?: ISealedReaction;
    /** The message it quotes. */
    replyTo?: string;
    /** A voice message: its length and waveform (its audio in `files`). */
    voice?: { duration_ms: number; waveform?: number[] };
}

/** Result of {@link useChatTimeline}. */
export interface IUseChatTimeline {
    /**
     * Adds an option to a poll open to new options (without voting for
     * it). Rejects on failure.
     */
    addPollOption: (id: string, text: string) => Promise<void>;
    /** Closes a poll early. Rejects on failure. */
    closePoll: (id: string) => Promise<void>;
    /** Deletes a message (a tombstone shows). Rejects on failure. */
    deleteMessage: (id: string) => Promise<void>;
    /** Drops a message that failed to send. */
    discard: (id: string) => void;
    /** Replaces a message's body. Rejects on failure. */
    edit: (id: string, body: string) => Promise<void>;
    /** The first page failed to load. */
    error: boolean;
    /**
     * Bumped each time the loaded messages are replaced (a jump): the list
     * showing them starts over.
     */
    generation: number;
    /** Opens the chat at a message (a link, a search result, a pin). */
    jumpTo: (id: string) => void;
    /** Back to the latest messages, loading them if needed. */
    jumpToLatest: () => void;
    /**
     * The user's read position when the chat was opened: messages after it
     * were unread then. Stays put while the chat is open.
     */
    lastReadOnOpen: number;
    /** The first page is loading. */
    loading: boolean;
    /** A newer page is loading. */
    loadingNewer: boolean;
    /** An older page is loading. */
    loadingOlder: boolean;
    /** Loads the page after the newest loaded message (after a jump). */
    loadNewer: () => void;
    /** Loads the page before the oldest loaded message. */
    loadOlder: () => void;
    /** Says the user has read up to a seq (sent throttled, forward only). */
    markRead: (seq: number) => void;
    /** Pins or unpins a message. Rejects on failure. */
    pin: (id: string, pinned: boolean) => Promise<void>;
    /** Adds or removes the user's reaction. Rejects on failure. */
    react: (id: string, emoji: string, on: boolean) => Promise<void>;
    /** Sends a failed message again. */
    retry: (id: string) => void;
    /** The thread's first message, kept live (with `thread`). */
    root: Message | null;
    /**
     * Sends a message (shown at once, marked while sending): its text, the
     * message it quotes, its files (uploaded already), or a voice message.
     * From an older part of the chat, back to the latest first. Returns
     * the new message's id, which the server keeps.
     */
    send: (body: string, extra?: IOutgoing) => string;
    /**
     * Posts a poll (`question` is its body). Not shown before the server
     * has it; rejects on failure, for the form to say why.
     */
    sendPoll: (
        question: string,
        poll: ChatsPostMessageInputPoll,
    ) => Promise<void>;
    /** The message jumped to, to highlight; `null` once seen. */
    target: string | null;
    timeline: ITimeline;
    /**
     * Votes in a poll (replacing the user's votes), or takes them back
     * with none. Rejects on failure.
     */
    vote: (id: string, options: number[]) => Promise<void>;
}

/**
 * One chat's main timeline, kept live: loads the latest messages (and
 * older ones up to the first unread), applies the chat's events in seq
 * order from the socket (catching up after a gap, a reconnect, or by
 * polling without realtime), and sends, edits and deletes messages.
 *
 * `chat` is the chat's id, its last seq and the user's read position in it;
 * `enabled` is false when the user can't read it. Options:
 * - `around` opens it at a message instead of the latest ones;
 * - `thread` makes it a thread's replies (its first message in `root`),
 *   sending replies there and marking the thread read.
 */
/** A send refused for an older generation of its chat's group (409). */
function isStaleGeneration(err: unknown): boolean {
    const response = (
        err as {
            response?: {
                data?: { fields?: Record<string, unknown> };
                status?: number;
            };
        } | null
    )?.response;
    return response?.status === 409 && !!response.data?.fields?.generation;
}

export default function useChatTimeline(
    chat: { id: string; lastReadSeq: number; lastSeq: number },
    enabled: boolean,
    {
        around,
        recover,
        seal,
        thread,
    }: {
        around?: string;
        /**
         * A private chat whose group restarted (a send refused for an
         * older generation): reads it again and brings its group up to
         * date, before the send is tried once more.
         */
        recover?: () => Promise<void>;
        /**
         * A private chat: encrypts a message (its text, files' keys and
         * voice) for it, sent as a ciphertext; or an edit of one.
         */
        seal?: (
            id: string,
            body: string,
            extra: IOutgoing,
        ) => Promise<{ ciphertext: string; epoch: number; generation: number }>;
        thread?: string;
    } = {},
): IUseChatTimeline {
    const { chats: api } = useAPI();
    const { workspace } = useWorkspace();
    const { markRead: markListRead, markThreadRead, unread } = useChats();
    const { user } = useAuth();
    // A sealed send, tried again once its chat's group is caught up when
    // refused for an older generation.
    const retrying = React.useCallback(
        async <T,>(send: () => Promise<T>): Promise<T> => {
            try {
                return await send();
            } catch (err) {
                if (!recover || !isStaleGeneration(err)) throw err;
                await recover();
                return send();
            }
        },
        [recover],
    );
    const me = user?.id;
    const { onConnected, status, subscribe } = useRealtime();
    const { getLogger } = useLogger();
    const logger = React.useMemo(
        () => getLogger('@busypeople/ui/hooks/chats:timeline'),
        [getLogger],
    );

    // Empty, as a chat's main timeline or a thread's replies.
    const empty = React.useMemo(
        () => (thread ? threadTimeline(thread) : emptyTimeline),
        [thread],
    );
    // Opened lately (not at a given message): shown at once.
    const key = workspace ? cacheKey(workspace.id, chat.id, thread) : null;
    const [cached] = React.useState(() => {
        const kept = key && !around ? cache.get(key) : undefined;
        // Every followed thread read meanwhile (elsewhere, unseen): no dot.
        if (kept && !thread && unread.get(chat.id)?.threads === 0) {
            return { ...kept, timeline: withoutUnreadReplies(kept.timeline) };
        }
        return kept;
    });
    const [timeline, setTimeline] = React.useState<ITimeline>(
        cached?.timeline ?? empty,
    );
    // A thread's first message, in a timeline of its own to follow it.
    const [rootTimeline, setRootTimeline] = React.useState<ITimeline>(
        cached?.root ?? emptyTimeline,
    );
    const [loading, setLoading] = React.useState(!cached);
    const [loadingOlder, setLoadingOlder] = React.useState(false);
    const [loadingNewer, setLoadingNewer] = React.useState(false);
    const [generation, setGeneration] = React.useState(0);
    const [target, setTarget] = React.useState<string | null>(around ?? null);
    const [error, setError] = React.useState(false);
    const [lastReadOnOpen, setLastReadOnOpen] = React.useState(
        chat.lastReadSeq,
    );
    const [sync, setSync] = React.useState<ChatTimelineSync | null>(null);
    const timelineRef = React.useRef(timeline);
    const rootTimelineRef = React.useRef(rootTimeline);
    React.useEffect(() => {
        timelineRef.current = timeline;
        rootTimelineRef.current = rootTimeline;
    }, [rootTimeline, timeline]);

    const workspaceId = workspace?.id;
    const chatId = chat.id;
    const lastSeqRef = React.useRef(chat.lastSeq);
    const aroundRef = React.useRef(around);
    React.useEffect(() => {
        lastSeqRef.current = Math.max(lastSeqRef.current, chat.lastSeq);
    }, [chat.lastSeq]);
    // The user's read position, kept from the list and moved forward here;
    // starts over with another chat. A thread has its own, unknown here:
    // from 0, the server keeping it from going back (the chat's would
    // skip its replies older than the chat's last read message).
    const readFrom = thread ? 0 : chat.lastReadSeq;
    const lastReadRef = React.useRef(readFrom);
    const readChatRef = React.useRef(chatId);
    const wantedRead = React.useRef(0);
    React.useEffect(() => {
        if (readChatRef.current !== chatId) {
            readChatRef.current = chatId;
            lastReadRef.current = readFrom;
            wantedRead.current = 0;
        } else {
            lastReadRef.current = Math.max(lastReadRef.current, readFrom);
        }
    }, [chatId, readFrom]);

    // A thread: its first message and its replies, oldest first.
    const loadThread = React.useCallback(
        async (root: string, signal: { cancelled: boolean }) => {
            if (!workspaceId) return;
            let next = threadTimeline(root);
            for (let page = 0; page < THREAD_PAGES; page++) {
                const res = await api.chatsIdMessagesMessageIdThreadGet(
                    workspaceId,
                    chatId,
                    root,
                    next.messages.at(-1)?.seq,
                    THREAD_PAGE_SIZE,
                );
                if (signal.cancelled) return;
                if (page === 0) {
                    setRootTimeline(
                        withPage(emptyTimeline, [res.data.root as Message], {
                            direction: 'latest',
                            limit: 1,
                        }),
                    );
                }
                next = withPage(next, res.data.replies as Message[], {
                    direction: 'newer',
                    limit: THREAD_PAGE_SIZE,
                });
                if (next.newerDone) break;
            }
            next = { ...next, olderDone: true };
            setTimeline((current) => ({ ...next, pending: current.pending }));
            return next;
        },
        [api, chatId, workspaceId],
    );

    // The latest messages, and older ones up to the first unread.
    const loadLatest = React.useCallback(
        async (signal: { cancelled: boolean }) => {
            if (!workspaceId) return;
            if (thread) return loadThread(thread, signal);
            const res = await api.chatsIdMessagesGet(
                workspaceId,
                chatId,
                undefined,
                undefined,
                undefined,
                PAGE_SIZE,
            );
            if (signal.cancelled) return;
            let next = withPage(emptyTimeline, res.data.list as Message[], {
                direction: 'latest',
                limit: PAGE_SIZE,
            });
            for (let page = 1; page < UNREAD_PAGES; page++) {
                const oldest = next.messages[0];
                if (
                    next.olderDone ||
                    !oldest ||
                    oldest.seq <= lastReadRef.current
                ) {
                    break;
                }
                const older = await api.chatsIdMessagesGet(
                    workspaceId,
                    chatId,
                    oldest.seq,
                    undefined,
                    undefined,
                    PAGE_SIZE,
                );
                if (signal.cancelled) return;
                next = withPage(next, older.data.list as Message[], {
                    direction: 'older',
                    limit: PAGE_SIZE,
                });
            }
            setTimeline((current) => ({ ...next, pending: current.pending }));
            return next;
        },
        [api, chatId, loadThread, thread, workspaceId],
    );

    // A message read again (a poll's voters and the user's votes): the
    // main timeline's page around it, or the thread's page from it.
    const refreshMessage = React.useCallback(
        async (id: string) => {
            if (!workspaceId) return;
            const known =
                timelineRef.current.messages.find((m) => m.id === id) ??
                rootTimelineRef.current.messages.find((m) => m.id === id);
            let fresh: Message | undefined;
            if (known?.thread_root) {
                const res = await api.chatsIdMessagesMessageIdThreadGet(
                    workspaceId,
                    chatId,
                    known.thread_root,
                    known.seq - 1,
                    1,
                );
                fresh = (res.data.replies as Message[]).find(
                    (m) => m.id === id,
                );
            } else {
                const res = await api.chatsIdMessagesGet(
                    workspaceId,
                    chatId,
                    undefined,
                    undefined,
                    id,
                    1,
                );
                fresh = (res.data.list as Message[]).find((m) => m.id === id);
            }
            if (!fresh) return;
            const message = fresh;
            setTimeline((t) => withMessage(t, message));
            setRootTimeline((t) => withMessage(t, message));
        },
        [api, chatId, workspaceId],
    );

    // Poll changes: counts apply at once, voters once read again.
    const pollTimers = React.useRef(
        new Map<string, ReturnType<typeof setTimeout>>(),
    );
    React.useEffect(() => {
        const timers = pollTimers.current;
        return () => {
            for (const timer of timers.values()) clearTimeout(timer);
        };
    }, []);
    const schedulePollRefresh = React.useCallback(
        (id: string) => {
            clearTimeout(pollTimers.current.get(id));
            pollTimers.current.set(
                id,
                setTimeout(() => {
                    pollTimers.current.delete(id);
                    refreshMessage(id).catch((err: unknown) =>
                        logger.debug('failed to read a poll again', {
                            chat: chatId,
                            messageId: id,
                            ...describeError(err),
                        }),
                    );
                }, POLL_REFRESH_MS),
            );
        },
        [chatId, logger, refreshMessage],
    );

    // The messages around one.
    const loadAround = React.useCallback(
        async (id: string, signal: { cancelled: boolean }) => {
            if (!workspaceId) return;
            const res = await api.chatsIdMessagesGet(
                workspaceId,
                chatId,
                undefined,
                undefined,
                id,
                PAGE_SIZE,
            );
            if (signal.cancelled) return;
            const next = withPage(empty, res.data.list as Message[], {
                direction: 'around',
                limit: PAGE_SIZE,
            });
            setTimeline((current) => ({ ...next, pending: current.pending }));
            return next;
        },
        [api, chatId, empty, workspaceId],
    );

    // Opens the chat: first pages (or those kept from last time, then what
    // changed since), then live events.
    const cachedRef = React.useRef(cached);
    React.useEffect(() => {
        const kept = cachedRef.current;
        cachedRef.current = undefined;
        if (!kept) {
            setTimeline(empty);
            setRootTimeline(emptyTimeline);
        }
        setError(false);
        // In a thread, no "New messages" line.
        setLastReadOnOpen(
            thread ? Number.MAX_SAFE_INTEGER : lastReadRef.current,
        );
        if (!enabled || !workspaceId) {
            setLoading(false);
            return;
        }
        setLoading(!kept);
        const signal = { cancelled: false };
        let current: ChatTimelineSync | null = null;
        // Live events from `from` on.
        const follow = (from: number) => {
            current?.dispose();
            current = new ChatTimelineSync({
                apply: (event) => {
                    setTimeline((t) => applyTimelineEvent(t, event, me));
                    setRootTimeline((t) => applyTimelineEvent(t, event, me));
                    if (event.type.startsWith('poll.')) {
                        schedulePollRefresh(
                            String(
                                (event.data as { message?: string })?.message,
                            ),
                        );
                    }
                },
                fetchEvents: (after) =>
                    api
                        .chatsIdEventsGet(workspaceId, chatId, after, 1000)
                        .then((r) => ({
                            list: r.data.list as IChatEvent[],
                            more: r.data.more,
                        }))
                        .catch((err: unknown) => {
                            const status = (
                                err as {
                                    response?: { status?: number };
                                }
                            ).response?.status;
                            throw status === 410
                                ? new ChatEventsGoneError()
                                : err;
                        }),
                from,
                onError: (err) =>
                    logger.debug('failed to catch up a chat', {
                        chat: chatId,
                        ...describeError(err),
                    }),
                // Too far behind: starts over from the latest.
                onGone: () => {
                    aroundRef.current = undefined;
                    void start();
                },
            });
            setSync(current);
            return current;
        };
        const start = () =>
            (aroundRef.current
                ? loadAround(aroundRef.current, signal)
                : loadLatest(signal)
            )
                .then((loaded) => {
                    if (signal.cancelled || !loaded) return;
                    // Opened around a message: events from the latest.
                    follow(Math.max(latestSeq(loaded), lastSeqRef.current));
                })
                .catch((err: unknown) => {
                    if (signal.cancelled) return;
                    logger.warn('failed to load messages', {
                        chat: chatId,
                        ...describeError(err),
                    });
                    setError(true);
                })
                .finally(() => {
                    if (!signal.cancelled) setLoading(false);
                });
        if (kept) {
            // What changed since it was kept.
            void follow(latestSeq(kept.timeline)).catchUp();
        } else {
            void start();
        }
        return () => {
            signal.cancelled = true;
            current?.dispose();
            setSync(null);
        };
    }, [
        api,
        chatId,
        empty,
        enabled,
        loadAround,
        loadLatest,
        logger,
        me,
        schedulePollRefresh,
        thread,
        workspaceId,
    ]);

    // Kept for next time, once loaded up to the latest.
    React.useEffect(() => {
        if (!key || loading || error || around || !timeline.newerDone) return;
        remember(key, { root: rootTimeline, timeline });
    }, [around, error, key, loading, rootTimeline, timeline]);

    // Live events of this chat.
    React.useEffect(() => {
        if (!sync) return;
        return subscribe((frame) => {
            if (
                frame.type === 'chat.event' &&
                frame.workspace === workspaceId &&
                frame.chat === chatId
            ) {
                sync.push(frame.data as IChatEvent);
            }
        });
    }, [chatId, subscribe, sync, workspaceId]);

    // A member's data erased: their messages a former member's here, and
    // the workspace's kept timelines read again when opened.
    useMemberErased((workspace, user) => {
        if (workspace !== workspaceId) return;
        for (const k of [...cache.keys()]) {
            if (k.startsWith(`${workspace}|`)) cache.delete(k);
        }
        const at = new Date().toISOString();
        setTimeline((t) => eraseTimelineMember(t, user, at));
        setRootTimeline((t) => eraseTimelineMember(t, user, at));
    });

    // What the socket missed while away.
    React.useEffect(() => {
        if (!sync) return;
        return onConnected(({ reconnected }) => {
            if (reconnected) void sync.catchUp();
        });
    }, [onConnected, sync]);

    // Without realtime, polls.
    React.useEffect(() => {
        if (!sync || status !== 'unavailable') return;
        const timer = setInterval(() => void sync.catchUp(), POLL_INTERVAL_MS);
        return () => clearInterval(timer);
    }, [status, sync]);

    const loadOlder = React.useCallback(() => {
        const oldest = timelineRef.current.messages[0];
        if (!workspaceId || !oldest || loadingOlder) return;
        if (timelineRef.current.olderDone) return;
        setLoadingOlder(true);
        api.chatsIdMessagesGet(
            workspaceId,
            chatId,
            oldest.seq,
            undefined,
            undefined,
            PAGE_SIZE,
        )
            .then((res) =>
                setTimeline((t) =>
                    withPage(t, res.data.list as Message[], {
                        direction: 'older',
                        limit: PAGE_SIZE,
                    }),
                ),
            )
            .catch((err: unknown) =>
                logger.debug('failed to load older messages', {
                    chat: chatId,
                    ...describeError(err),
                }),
            )
            .finally(() => setLoadingOlder(false));
    }, [api, chatId, loadingOlder, logger, workspaceId]);

    // Posts a message shown as sending.
    const post = React.useCallback(
        (id: string, body: string, extra: IOutgoing = {}) => {
            if (!workspaceId) return;
            retrying(() =>
                (seal ? seal(id, body, extra) : Promise.resolve(null)).then(
                    (sealed) =>
                        api.chatsIdMessagesPost(workspaceId, chatId, {
                            body: sealed ? '' : body,
                            ciphertext: sealed?.ciphertext,
                            epoch: sealed?.epoch,
                            files: extra.files?.length
                                ? extra.files
                                : undefined,
                            generation: sealed?.generation,
                            id,
                            reply_to: extra.replyTo,
                            thread_root: thread,
                            // Inside the ciphertext in a private chat.
                            voice: sealed ? undefined : extra.voice,
                        }),
                ),
            )
                .then((res) => {
                    // Off the latest messages, it shows once back there.
                    setTimeline((t) =>
                        withoutPending(
                            applyTimelineEvent(t, {
                                data: res.data,
                                type: 'message.created',
                            }),
                            id,
                        ),
                    );
                    // Sending reads the chat (or the thread) up to it.
                    lastReadRef.current = Math.max(
                        lastReadRef.current,
                        res.data.seq,
                    );
                    if (!thread) markListRead(chatId, res.data.seq);
                })
                .catch((err: unknown) => {
                    logger.debug('failed to send a message', {
                        chat: chatId,
                        ...describeError(err),
                    });
                    setTimeline((t) => withFailure(t, id, sendFailure(err)));
                });
        },
        [
            api,
            chatId,
            logger,
            markListRead,
            retrying,
            seal,
            thread,
            workspaceId,
        ],
    );

    // Replaces the messages by the latest ones (after a jump).
    const jumpToLatest = React.useCallback(() => {
        setTarget(null);
        if (timelineRef.current.newerDone) return;
        const signal = { cancelled: false };
        loadLatest(signal)
            .then(() => setGeneration((g) => g + 1))
            .catch((err: unknown) =>
                logger.debug('failed to load the latest messages', {
                    chat: chatId,
                    ...describeError(err),
                }),
            );
    }, [chatId, loadLatest, logger]);

    const jumpTo = React.useCallback(
        (id: string) => {
            setTarget(id);
            // Already loaded: no need to load it again.
            if (timelineRef.current.messages.some((m) => m.id === id)) {
                setGeneration((g) => g + 1);
                return;
            }
            loadAround(id, { cancelled: false })
                .then(() => setGeneration((g) => g + 1))
                .catch((err: unknown) =>
                    logger.debug('failed to open a message', {
                        chat: chatId,
                        messageId: id,
                        ...describeError(err),
                    }),
                );
        },
        [chatId, loadAround, logger],
    );

    const loadNewer = React.useCallback(() => {
        const newest = timelineRef.current.messages.at(-1);
        if (!workspaceId || !newest || loadingNewer) return;
        if (timelineRef.current.newerDone) return;
        setLoadingNewer(true);
        const page = thread
            ? api
                  .chatsIdMessagesMessageIdThreadGet(
                      workspaceId,
                      chatId,
                      thread,
                      newest.seq,
                      THREAD_PAGE_SIZE,
                  )
                  .then((res) => ({
                      limit: THREAD_PAGE_SIZE,
                      list: res.data.replies as Message[],
                  }))
            : api
                  .chatsIdMessagesGet(
                      workspaceId,
                      chatId,
                      undefined,
                      newest.seq,
                      undefined,
                      PAGE_SIZE,
                  )
                  .then((res) => ({
                      limit: PAGE_SIZE,
                      list: res.data.list as Message[],
                  }));
        page.then(({ limit, list }) =>
            setTimeline((t) =>
                withPage(t, list, { direction: 'newer', limit }),
            ),
        )
            .catch((err: unknown) =>
                logger.debug('failed to load newer messages', {
                    chat: chatId,
                    ...describeError(err),
                }),
            )
            .finally(() => setLoadingNewer(false));
    }, [api, chatId, loadingNewer, logger, thread, workspaceId]);

    const send = React.useCallback(
        (body: string, extra: IOutgoing = {}) => {
            if (!timelineRef.current.newerDone) jumpToLatest();
            const id = newMessageId();
            setTimeline((t) =>
                withSending(t, {
                    body,
                    created_at: new Date().toISOString(),
                    files: extra.files,
                    id,
                    private_files: extra.privateFiles,
                    reply_to: extra.replyTo,
                    voice: extra.voice,
                }),
            );
            post(id, body, extra);
            return id;
        },
        [jumpToLatest, post],
    );

    const sendPoll = React.useCallback(
        async (question: string, poll: ChatsPostMessageInputPoll) => {
            if (!workspaceId) return;
            if (!timelineRef.current.newerDone) jumpToLatest();
            const res = await api.chatsIdMessagesPost(workspaceId, chatId, {
                body: question,
                id: newMessageId(),
                poll,
                thread_root: thread,
            });
            setTimeline((t) =>
                applyTimelineEvent(t, {
                    data: res.data,
                    type: 'message.created',
                }),
            );
        },
        [api, chatId, jumpToLatest, thread, workspaceId],
    );

    const retry = React.useCallback(
        (id: string) => {
            const failed = timelineRef.current.pending.find((p) => p.id === id);
            if (!failed) return;
            const next = retryId(failed);
            setTimeline((t) =>
                withSending(next === id ? t : withoutPending(t, id), {
                    body: failed.body,
                    created_at:
                        next === id
                            ? failed.created_at
                            : new Date().toISOString(),
                    files: failed.files,
                    id: next,
                    private_files: failed.private_files,
                    reply_to: failed.reply_to,
                    voice: failed.voice,
                }),
            );
            post(next, failed.body, {
                files: failed.files,
                privateFiles: failed.private_files,
                replyTo: failed.reply_to,
                voice: failed.voice,
            });
        },
        [post],
    );

    // The user's id, for their own reactions.
    const meRef = React.useRef(me);
    React.useEffect(() => {
        meRef.current = me;
    }, [me]);

    const react = React.useCallback(
        async (id: string, emoji: string, on: boolean) => {
            if (!workspaceId || !meRef.current) return;
            // Shown at once, taken back if refused.
            const change = (added: boolean) => {
                const event = {
                    data: { emoji, message: id, user: meRef.current },
                    type: added ? 'reaction.added' : 'reaction.removed',
                };
                setTimeline((t) => applyTimelineEvent(t, event, me));
                setRootTimeline((t) => applyTimelineEvent(t, event, me));
            };
            change(on);
            try {
                // A private chat: an encrypted message saying so.
                if (seal) {
                    const reactionId = newMessageId();
                    const reaction = { emoji, message: id, on };
                    await retrying(async () => {
                        const sealed = await seal(reactionId, '', {
                            reaction,
                        });
                        await api.chatsIdMessagesPost(workspaceId, chatId, {
                            body: '',
                            ciphertext: sealed.ciphertext,
                            epoch: sealed.epoch,
                            generation: sealed.generation,
                            id: reactionId,
                            thread_root: thread,
                        });
                    });
                } else if (on) {
                    await api.chatsIdMessagesMessageIdReactionsEmojiPut(
                        workspaceId,
                        chatId,
                        id,
                        emoji,
                    );
                } else {
                    await api.chatsIdMessagesMessageIdReactionsEmojiDelete(
                        workspaceId,
                        chatId,
                        id,
                        emoji,
                    );
                }
            } catch (err) {
                change(!on);
                throw err;
            }
        },
        [api, chatId, me, retrying, seal, thread, workspaceId],
    );

    const pin = React.useCallback(
        async (id: string, pinned: boolean) => {
            if (!workspaceId) return;
            if (pinned) {
                await api.chatsIdMessagesMessageIdPinPut(
                    workspaceId,
                    chatId,
                    id,
                );
            } else {
                await api.chatsIdMessagesMessageIdPinDelete(
                    workspaceId,
                    chatId,
                    id,
                );
            }
            const event = {
                data: { message: id },
                type: pinned ? 'message.pinned' : 'message.unpinned',
            };
            setTimeline((t) => applyTimelineEvent(t, event, me));
            setRootTimeline((t) => applyTimelineEvent(t, event, me));
        },
        [api, chatId, me, workspaceId],
    );

    const discard = React.useCallback((id: string) => {
        setTimeline((t) => withoutPending(t, id));
    }, []);

    const edit = React.useCallback(
        async (id: string, body: string) => {
            if (!workspaceId) return;
            const res = await retrying(async () => {
                const sealed = seal
                    ? await seal(id, body, { editing: true })
                    : null;
                return api.chatsIdMessagesMessageIdPatch(
                    workspaceId,
                    chatId,
                    id,
                    sealed
                        ? {
                              ciphertext: sealed.ciphertext,
                              epoch: sealed.epoch,
                              generation: sealed.generation,
                          }
                        : { body },
                );
            });
            setTimeline((t) =>
                applyTimelineEvent(t, {
                    data: res.data,
                    type: 'message.updated',
                }),
            );
        },
        [api, chatId, retrying, seal, workspaceId],
    );

    const deleteMessage = React.useCallback(
        async (id: string) => {
            if (!workspaceId) return;
            await api.chatsIdMessagesMessageIdDelete(workspaceId, chatId, id);
            const message = timelineRef.current.messages.find(
                (m) => m.id === id,
            );
            if (!message) return;
            // The tombstone; the event brings the server's.
            setTimeline((t) =>
                applyTimelineEvent(t, {
                    data: {
                        ...message,
                        body: '',
                        deleted_at: new Date().toISOString(),
                        files: [],
                        reactions: [],
                    },
                    type: 'message.deleted',
                }),
            );
        },
        [api, chatId, workspaceId],
    );

    // The read position: sent at most every second, forward only.
    const readTimer = React.useRef<ReturnType<typeof setTimeout>>(undefined);
    // The "New messages" line, gone a few seconds after it was read.
    const lineTimer = React.useRef<ReturnType<typeof setTimeout>>(undefined);
    React.useEffect(
        () => () => {
            clearTimeout(readTimer.current);
            readTimer.current = undefined;
            clearTimeout(lineTimer.current);
            lineTimer.current = undefined;
        },
        [/* effect dep */ chatId],
    );
    const markRead = React.useCallback(
        (seq: number) => {
            if (!workspaceId) return;
            if (!thread) {
                clearTimeout(lineTimer.current);
                lineTimer.current = setTimeout(() => {
                    lineTimer.current = undefined;
                    setLastReadOnOpen((l) => Math.max(l, seq));
                }, NEW_LINE_MS);
            }
            if (seq <= lastReadRef.current) return;
            wantedRead.current = Math.max(wantedRead.current, seq);
            if (readTimer.current) return;
            readTimer.current = setTimeout(() => {
                readTimer.current = undefined;
                const target = wantedRead.current;
                if (target <= lastReadRef.current) return;
                lastReadRef.current = target;
                (thread
                    ? api
                          .chatsIdThreadsMessageIdReadPost(
                              workspaceId,
                              chatId,
                              thread,
                              { seq: target },
                          )
                          // The thread's dot in the list: counts again.
                          .then(() => markThreadRead())
                    : api
                          .chatsIdReadPost(workspaceId, chatId, {
                              seq: target,
                          })
                          .then((res) =>
                              markListRead(chatId, res.data.last_read_seq),
                          )
                ).catch((err: unknown) =>
                    logger.debug('failed to mark a chat read', {
                        chat: chatId,
                        ...describeError(err),
                    }),
                );
            }, READ_INTERVAL_MS);
        },
        [
            api,
            chatId,
            logger,
            markListRead,
            markThreadRead,
            thread,
            workspaceId,
        ],
    );

    const vote = React.useCallback(
        async (id: string, options: number[]) => {
            if (!workspaceId) return;
            if (options.length > 0) {
                await api.chatsIdMessagesMessageIdVotesPut(
                    workspaceId,
                    chatId,
                    id,
                    { options },
                );
            } else {
                await api.chatsIdMessagesMessageIdVotesDelete(
                    workspaceId,
                    chatId,
                    id,
                );
            }
            await refreshMessage(id);
        },
        [api, chatId, refreshMessage, workspaceId],
    );

    const addPollOption = React.useCallback(
        async (id: string, text: string) => {
            if (!workspaceId) return;
            await api.chatsIdMessagesMessageIdOptionsPost(
                workspaceId,
                chatId,
                id,
                { text },
            );
            await refreshMessage(id);
        },
        [api, chatId, refreshMessage, workspaceId],
    );

    const closePoll = React.useCallback(
        async (id: string) => {
            if (!workspaceId) return;
            await api.chatsIdMessagesMessageIdClosePost(
                workspaceId,
                chatId,
                id,
            );
            await refreshMessage(id);
        },
        [api, chatId, refreshMessage, workspaceId],
    );

    return {
        addPollOption,
        closePoll,
        deleteMessage,
        discard,
        edit,
        error,
        generation,
        jumpTo,
        jumpToLatest,
        lastReadOnOpen,
        loading,
        loadingNewer,
        loadingOlder,
        loadNewer,
        loadOlder,
        markRead,
        pin,
        react,
        retry,
        root: rootTimeline.messages[0] ?? null,
        send,
        sendPoll,
        target,
        timeline,
        vote,
    };
}
