import React from 'react';

import { applyChatListEvent, type ChatList } from '@busypeople/lib/chats/list';
import type { IChatEvent } from '@busypeople/lib/chats/sync';
import {
    applyMessageCreated,
    applyMessageDeleted,
    applyRead,
    type IChatUnread,
    type IUnreadMessage,
} from '@busypeople/lib/chats/unread';
import { describeError } from '@busypeople/lib/error/describe';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import ChatsContext, {
    type Chat,
    type IChatsValue,
} from '@busypeople/ui/hooks/chats/context';
import { applyToKeptTimelines } from '@busypeople/ui/hooks/chats/use-timeline';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { refreshMember } from '@busypeople/ui/hooks/members/use-member';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

// Waits this long for more stale counts before asking `/chats/sync` again.
const SYNC_DEBOUNCE_MS = 500;
// Without realtime, asks for changes this often.
const POLL_INTERVAL_MS = 30_000;

interface IChatsProviderProps {
    /** The user administers the workspace. */
    workspaceAdmin: boolean;
}

/** Unread counts of a chat known only from the list. */
/** How long a new reaction shows on its chat in the list. */
const REACTION_SHOWN_MS = 5_000;

function unreadOf(chat: Chat): IChatUnread {
    return {
        chat: chat.id,
        last_read_seq: chat.membership?.last_read_seq ?? 0,
        last_seq: chat.last_seq,
        mentions: 0,
        threads: 0,
        unread: 0,
        unread_thread: null,
    };
}

/**
 * Loads the user's chats in the current workspace with their unread
 * counts, and keeps them up to date from the realtime socket (or by
 * polling when realtime is off). Provides them through
 * {@link ChatsContext}. Must be inside the realtime provider.
 */
export default function ChatsProvider({
    children,
    workspaceAdmin,
}: React.PropsWithChildren<IChatsProviderProps>) {
    const { chats: api, ready: apiReady } = useAPI();
    const { user } = useAuth();
    const { workspace } = useWorkspace();
    const { onConnected, status, subscribe } = useRealtime();
    // Off (the setting, or the plan): no chats, nothing read or followed.
    const chatsOn = useWorkspaceSettings().chats.enabled;
    const { getLogger } = useLogger();
    const logger = React.useMemo(
        () => getLogger('@busypeople/ui/hooks/chats'),
        [getLogger],
    );

    const [chats, setChats] = React.useState<ChatList>(new Map());
    const [unread, setUnread] = React.useState<
        ReadonlyMap<string, IChatUnread>
    >(new Map());
    const [ready, setReady] = React.useState(false);
    const [error, setError] = React.useState(false);

    const workspaceId = workspace?.id;
    const me = user?.id;
    const enabled = apiReady && !!workspaceId && !!me && chatsOn;

    const loadSync = React.useCallback(() => {
        if (!enabled) return;
        api.chatsSyncGet(workspaceId!)
            .then((res) =>
                setUnread(new Map(res.data.list.map((u) => [u.chat, u]))),
            )
            .catch((err: unknown) =>
                logger.debug(
                    'failed to load unread counts',
                    describeError(err),
                ),
            );
    }, [api, enabled, logger, workspaceId]);

    const load = React.useCallback(() => {
        if (!enabled) return;
        api.chatsGet(workspaceId!, undefined, undefined, true)
            .then((res) => {
                // One that changed since it was asked for (its events went
                // further than the answer) stays as it is now.
                setChats(
                    (list) =>
                        new Map(
                            res.data.list.map((c) => {
                                const now = list.get(c.id);
                                return [
                                    c.id,
                                    now && now.last_seq > c.last_seq ? now : c,
                                ];
                            }),
                        ),
                );
                setError(false);
            })
            .catch((err: unknown) => {
                logger.warn('failed to load chats', describeError(err));
                setError(true);
            })
            .finally(() => setReady(true));
        loadSync();
    }, [api, enabled, loadSync, logger, workspaceId]);

    // Stale counts, debounced: several events in a row ask once.
    const syncTimer = React.useRef<ReturnType<typeof setTimeout>>(undefined);
    const scheduleSync = React.useCallback(() => {
        clearTimeout(syncTimer.current);
        syncTimer.current = setTimeout(loadSync, SYNC_DEBOUNCE_MS);
    }, [loadSync]);
    React.useEffect(() => () => clearTimeout(syncTimer.current), []);

    const upsert = React.useCallback((chat: Chat) => {
        setChats((list) => new Map(list).set(chat.id, chat));
        setUnread((u) =>
            u.has(chat.id) ? u : new Map(u).set(chat.id, unreadOf(chat)),
        );
    }, []);

    const [reactions, setReactions] = React.useState<
        ReadonlyMap<string, { at: number; emoji: string }>
    >(new Map());
    const [reactionSeqs, setReactionSeqs] = React.useState<
        ReadonlyMap<string, ReadonlySet<number>>
    >(new Map());

    // A reaction shows on its chat a few seconds, then goes.
    const reactionTimers = React.useRef(
        new Map<string, ReturnType<typeof setTimeout>>(),
    );
    React.useEffect(() => {
        const timers = reactionTimers.current;
        return () => {
            for (const timer of timers.values()) clearTimeout(timer);
        };
    }, []);
    const noteReaction = React.useCallback((chatId: string, emoji: string) => {
        const at = Date.now();
        setReactions((r) => new Map(r).set(chatId, { at, emoji }));
        clearTimeout(reactionTimers.current.get(chatId));
        reactionTimers.current.set(
            chatId,
            setTimeout(() => {
                reactionTimers.current.delete(chatId);
                setReactions((r) => {
                    if (r.get(chatId)?.at !== at) return r;
                    const next = new Map(r);
                    next.delete(chatId);
                    return next;
                });
            }, REACTION_SHOWN_MS),
        );
    }, []);

    const clearReaction = React.useCallback((chatId: string) => {
        setReactions((r) => {
            if (!r.has(chatId)) return r;
            const next = new Map(r);
            next.delete(chatId);
            return next;
        });
    }, []);

    const noteReactionSeqs = React.useCallback(
        (chatId: string, seqs: number[]) => {
            if (!seqs.length) return;
            setReactionSeqs((r) => {
                const known = r.get(chatId);
                if (known && seqs.every((s) => known.has(s))) return r;
                return new Map(r).set(
                    chatId,
                    new Set([...(known ?? []), ...seqs]),
                );
            });
        },
        [],
    );

    const remove = React.useCallback((id: string) => {
        setChats((list) => {
            const next = new Map(list);
            next.delete(id);
            return next;
        });
        setUnread((u) => {
            const next = new Map(u);
            next.delete(id);
            return next;
        });
    }, []);

    const fetchChat = React.useCallback(
        (id: string) => {
            if (!enabled) return;
            api.chatsIdGet(workspaceId!, id)
                .then((res) => {
                    const chat = res.data as Chat;
                    if (chat.membership && !chat.membership.hidden) {
                        upsert(chat);
                        scheduleSync();
                    } else {
                        remove(id);
                    }
                })
                .catch((err: unknown) => {
                    // 404: not a member any more, or the chat is gone.
                    logger.debug('failed to read a chat', {
                        chat: id,
                        ...describeError(err),
                    });
                    remove(id);
                });
        },
        [api, enabled, logger, remove, scheduleSync, upsert, workspaceId],
    );

    // Loads on start and on workspace change.
    React.useEffect(() => {
        setChats(new Map());
        setUnread(new Map());
        // Off: nothing to wait for.
        setReady(!chatsOn);
        load();
    }, [chatsOn, load]);

    // Catches up what the socket missed.
    React.useEffect(
        () =>
            onConnected(({ reconnected }) => {
                if (reconnected) load();
            }),
        [load, onConnected],
    );

    // Without realtime, polls.
    React.useEffect(() => {
        if (status !== 'unavailable') return;
        const timer = setInterval(load, POLL_INTERVAL_MS);
        return () => clearInterval(timer);
    }, [load, status]);

    // A direct chat with a bot (the others are private) closed or opened
    // again, live or while away: its integration was removed or added
    // again. The bot is read again, as no frame says it was removed; the
    // user too, who may be the one who left.
    const botChats = React.useRef<ReadonlyMap<string, Chat['state']>>(
        new Map(),
    );
    React.useEffect(() => {
        const before = botChats.current;
        const now = new Map<string, Chat['state']>();
        for (const c of chats.values()) {
            if (c.kind !== 'direct' || c.visibility === 'private') continue;
            now.set(c.id, c.state);
            const known = before.get(c.id);
            if (!workspaceId || !c.peer || !known || known === c.state) {
                continue;
            }
            refreshMember(workspaceId, c.peer);
            if (me) refreshMember(workspaceId, me);
        }
        botChats.current = now;
    }, [chats, me, workspaceId]);

    // The latest values, for the frame listener.
    const chatsRef = React.useRef(chats);
    const unreadRef = React.useRef(unread);
    React.useEffect(() => {
        chatsRef.current = chats;
        unreadRef.current = unread;
    }, [chats, unread]);

    const markRead = React.useCallback(
        (chatId: string, seq: number) => {
            const current = unreadRef.current.get(chatId);
            if (!current) return;
            const update = applyRead(current, seq);
            if (update.unread !== current) {
                const all = new Map(unreadRef.current).set(
                    chatId,
                    update.unread,
                );
                unreadRef.current = all;
                setUnread(all);
            }
            if (update.stale) scheduleSync();
        },
        [scheduleSync],
    );

    React.useEffect(() => {
        if (!workspaceId || !me || !chatsOn) return;
        return subscribe((frame) => {
            if (
                frame.type !== 'chat.event' ||
                frame.workspace !== workspaceId ||
                !frame.chat
            ) {
                return;
            }
            const chatId = frame.chat;
            const event = frame.data as IChatEvent;
            // Opened chats follow their events; kept ones miss those
            // without a seq (a thread read) on catching up.
            applyToKeptTimelines(workspaceId, chatId, event, me);
            const { chats: next, refetch } = applyChatListEvent(
                chatsRef.current,
                chatId,
                event,
                me,
            );
            if (next !== chatsRef.current) {
                chatsRef.current = next;
                setChats(next);
            }
            if (refetch) fetchChat(refetch);

            const data = (event.data ?? {}) as Record<string, unknown>;
            const chat = next.get(chatId);
            const current =
                unreadRef.current.get(chatId) ?? (chat && unreadOf(chat));
            if (!current) return;
            let update: { stale: boolean; unread: IChatUnread } | null = null;
            switch (event.type) {
                case 'reaction.added':
                    // Someone else's: shown on the chat until opened.
                    if (data.user !== me && typeof data.emoji === 'string') {
                        noteReaction(chatId, data.emoji);
                    }
                    break;
                case 'message.created':
                    update = applyMessageCreated(
                        current,
                        data as unknown as IUnreadMessage,
                        me,
                    );
                    break;
                case 'message.deleted':
                    update = applyMessageDeleted(
                        current,
                        data as unknown as IUnreadMessage,
                        me,
                    );
                    break;
                case 'member.read':
                    update = data.root
                        ? { stale: true, unread: current }
                        : applyRead(current, Number(data.seq));
                    break;
                case 'thread.read':
                    update = { stale: true, unread: current };
                    break;
            }
            if (!update) return;
            if (update.unread !== current) {
                const all = new Map(unreadRef.current).set(
                    chatId,
                    update.unread,
                );
                unreadRef.current = all;
                setUnread(all);
            }
            if (update.stale) scheduleSync();
        });
    }, [
        chatsOn,
        fetchChat,
        me,
        noteReaction,
        scheduleSync,
        subscribe,
        workspaceId,
    ]);

    const value = React.useMemo<IChatsValue>(
        () => ({
            chats,
            clearReaction,
            error,
            markRead,
            markThreadRead: scheduleSync,
            noteReaction,
            noteReactionSeqs,
            reactions,
            reactionSeqs,
            ready,
            refresh: load,
            remove,
            unread,
            upsert,
            workspaceAdmin,
        }),
        [
            chats,
            clearReaction,
            error,
            load,
            markRead,
            noteReaction,
            scheduleSync,
            noteReactionSeqs,
            reactions,
            reactionSeqs,
            ready,
            remove,
            unread,
            upsert,
            workspaceAdmin,
        ],
    );

    return (
        <ChatsContext.Provider value={value}>{children}</ChatsContext.Provider>
    );
}
