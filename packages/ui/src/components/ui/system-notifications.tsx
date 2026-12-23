import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { mentionedIds, messagePreview } from '@busypeople/lib/chats/messages';
import { chatPermissions } from '@busypeople/lib/chats/permissions';
import type { IChatEvent } from '@busypeople/lib/chats/sync';
import { newMessageId } from '@busypeople/lib/chats/timeline';
import { chatBadgeCount, messageNotice } from '@busypeople/lib/chats/unread';
import { nativeShortcodes } from '@busypeople/lib/emoji/catalog';
import { describeError } from '@busypeople/lib/error/describe';
import { isKnownNotification } from '@busypeople/lib/notifications/kinds';
import type {
    ChatsChatOutput as Chat,
    ChatsMessageOutput as ChatMessage,
} from '@busypeople/server/client/api';
import {
    type Notification,
    NotificationText,
} from '@busypeople/ui/components/notification-item';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useChats from '@busypeople/ui/hooks/chats/use';
import usePostMessage from '@busypeople/ui/hooks/chats/use-post-message';
import useEmoji from '@busypeople/ui/hooks/emoji/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import {
    useMemberName,
    useMembers,
} from '@busypeople/ui/hooks/members/use-member';
import useNotifications from '@busypeople/ui/hooks/notifications/use';
import usePrivateChats from '@busypeople/ui/hooks/private-chats/use';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useBurst from '@busypeople/ui/hooks/realtime/use-burst';
import useMissedChanges from '@busypeople/ui/hooks/realtime/use-missed-changes';
import useWorkHours from '@busypeople/ui/hooks/work-hours/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';

/** The newest unread notifications read on a frame: a burst fits. */
const NEWEST = 'items=0-4';

/**
 * A notification this much older than the newest one known isn't new: it
 * only comes up among the newest unread once those are read. With a margin:
 * of two made together, the older one may be listed last.
 */
const OLDER_MS = 60_000;

/** Messages of one chat this close together make one notification. */
const BURST_MS = 3000;

/** How long a message's text waits for the names it holds. */
const NAMES_WAIT = 3000;

/** A notification outside the app's window, as the platform shows it. */
export interface ISystemNotification {
    body: string;
    /** The page a click on it opens, from `/`; none: just the app. */
    path?: string;
    /**
     * Answers it from the notification (a chat's: the desktop's reply
     * field): sends `text` as a reply in the thread of the message it is
     * about (started if none), as the composer would, then marks the chat
     * read up to that message (a thread reply's: its thread). Resolves
     * once the server has the message (marking read may fail: logged),
     * rejects when it isn't sent. Absent: it can't be answered (the
     * bell's, or a chat the member can't post in now).
     */
    reply?: (text: string) => Promise<void>;
    title: string;
}

interface ISystemNotificationsProps {
    /**
     * A chat's name, as the chat list shows it (a direct chat: the other
     * member's name). Its own name by default.
     */
    chatName?: (chat: Chat) => string;
    /** Whether the page has the focus: nothing is shown outside it then. */
    hasFocus?: () => boolean;
    /** Shows a notification outside the app's window. */
    notify: (notification: ISystemNotification) => void;
    /** Shows the unread count on the app's icon; 0 takes it away. */
    setBadge: (count: number) => void;
}

/** New messages of a chat, shown as one notification. */
interface IChatBurst {
    chat: Chat;
    id: string;
    messages: ChatMessage[];
}

/** A notification as it is now: refreshed, it has the same id, a new date. */
const seenKey = (n: Notification) => `${n.id}|${n.created_at}`;

const ownName = (chat: Chat) => chat.name ?? '';

/**
 * The member's notifications outside the app's window, for the bell and
 * the chats:
 * - on the app's icon, the bell's unread count plus what each chat counts
 *   in the sidebar (`chatBadgeCount`);
 * - a system notification for each new notification of the bell, worded
 *   as its list words it, and for new chat messages the member is told of
 *   (`messageNotice`; a thread reply only in a thread they follow),
 *   several in a chat within a few seconds making one.
 *
 * Nothing is shown while the page has the focus, whichever page it is:
 * the bell, the chat list's badges and the chat itself say it then. Never
 * for the member's own actions. Renders nothing visible; mounted once in
 * the workspace's layout, inside its providers.
 */
export function SystemNotifications({
    chatName = ownName,
    hasFocus = () => document.hasFocus(),
    notify,
    setBadge,
}: ISystemNotificationsProps) {
    const { chats: chatsAPI, notifications: api } = useAPI();
    const { signedIn, user } = useAuth();
    const { chats, reactionSeqs, unread: chatUnread } = useChats();
    const { getLogger } = useLogger();
    const { unread } = useNotifications();
    const { subscribe } = useRealtime();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id;
    const userId = user?.id;
    // Notifications to word, then show.
    const [queue, setQueue] = useState<Notification[]>([]);
    const [bursts, setBursts] = useState<IChatBurst[]>([]);
    // Those queued already, unread before this started or come while the
    // page had the focus (the bell has them): never shown.
    const seen = useRef(new Set<string>());
    const focus = useRef(hasFocus);
    useEffect(() => {
        focus.current = hasFocus;
    }, [hasFocus]);
    // The chats as they are when a message comes.
    const chatsRef = useRef(chats);
    useEffect(() => {
        chatsRef.current = chats;
    }, [chats]);

    const chatCount = useMemo(() => {
        let count = 0;
        for (const [id, counts] of chatUnread) {
            const chat = chats.get(id);
            if (!chat) continue;
            count += chatBadgeCount(counts, chat.membership, {
                archived: chat.state === 'archived',
                reactions: reactionSeqs.get(id),
            });
        }
        return count;
    }, [chatUnread, chats, reactionSeqs]);

    useEffect(() => {
        setBadge(signedIn ? unread + chatCount : 0);
    }, [chatCount, setBadge, signedIn, unread]);
    useEffect(() => () => setBadge(0), [setBadge]);

    // Asked once for a burst: many may come at once after a cut.
    const checkRef = useRef<(() => void) | null>(null);
    const check = useBurst(() => checkRef.current?.());
    useEffect(() => {
        if (!workspaceId || !signedIn) return;
        let active = true;
        // When the newest one known was made.
        let newest = Number.NEGATIVE_INFINITY;
        const know = (list: Notification[]) => {
            for (const n of list) {
                seen.current.add(seenKey(n));
                newest = Math.max(newest, Date.parse(n.created_at));
            }
        };
        const log = getLogger(
            '@busypeople/ui/components/ui/system-notifications',
        );
        api.notificationsGet(workspaceId, NEWEST, true)
            .then(({ data }) => know(data.list))
            .catch((err: unknown) =>
                log.debug('notifications not read', describeError(err)),
            );
        // The frames say only their kind: the newest ones say the rest.
        checkRef.current = () => {
            // With the focus too: the bell says them, and they must not
            // show as new once it's gone.
            const focused = focus.current();
            api.notificationsGet(workspaceId, NEWEST, true)
                .then(({ data }) => {
                    if (!active) return;
                    const fresh = data.list.filter(
                        (n) =>
                            !seen.current.has(seenKey(n)) &&
                            Date.parse(n.created_at) >= newest - OLDER_MS &&
                            !n.read_at &&
                            isKnownNotification(n.kind) &&
                            (!n.actor || n.actor !== userId),
                    );
                    know(data.list);
                    if (focused || fresh.length === 0) return;
                    // Oldest first, as they came.
                    setQueue((q) => [...q, ...fresh.reverse()]);
                })
                .catch((err: unknown) =>
                    log.debug('notifications not read', describeError(err)),
                );
        };
        const stop = subscribe((frame) => {
            if (frame.type !== 'notification') return;
            if (frame.workspace && frame.workspace !== workspaceId) return;
            check();
        });
        return () => {
            active = false;
            checkRef.current = null;
            stop();
        };
    }, [api, check, getLogger, signedIn, subscribe, userId, workspaceId]);
    useMissedChanges(check);

    // New chat messages: gathered by chat for a few seconds, then worded.
    useEffect(() => {
        if (!workspaceId || !signedIn || !userId) return;
        let active = true;
        const log = getLogger(
            '@busypeople/ui/components/ui/system-notifications',
        );
        const gathering = new Map<string, ChatMessage[]>();
        const timers = new Set<number>();
        const shown = new Set<string>();
        const gather = (chatId: string, message: ChatMessage) => {
            if (!active || shown.has(message.id)) return;
            shown.add(message.id);
            const messages = gathering.get(chatId);
            if (messages) {
                messages.push(message);
                return;
            }
            gathering.set(chatId, [message]);
            const timer = window.setTimeout(() => {
                timers.delete(timer);
                const gathered = gathering.get(chatId) ?? [];
                gathering.delete(chatId);
                const chat = chatsRef.current.get(chatId);
                if (!active || !chat || focus.current()) return;
                setBursts((b) => [
                    ...b,
                    { chat, id: gathered[0].id, messages: gathered },
                ]);
            }, BURST_MS);
            timers.add(timer);
        };
        const stop = subscribe((frame) => {
            if (
                frame.type !== 'chat.event' ||
                frame.workspace !== workspaceId ||
                !frame.chat
            ) {
                return;
            }
            const event = frame.data as IChatEvent;
            if (event.type !== 'message.created' || focus.current()) return;
            const chatId = frame.chat;
            const message = event.data as ChatMessage;
            const chat = chatsRef.current.get(chatId);
            if (!chat || !message?.id) return;
            const notice = messageNotice(message, userId, chat.membership);
            if (notice === 'no') return;
            if (notice === 'yes' || !message.thread_root) {
                gather(chatId, message);
                return;
            }
            // A thread reply: the server says whether the member follows
            // the thread (the root counts their unread replies then).
            chatsAPI
                .chatsIdMessagesMessageIdThreadGet(
                    workspaceId,
                    chatId,
                    message.thread_root,
                    message.seq,
                    1,
                )
                .then(({ data }) => {
                    if (data.root.unread_replies) gather(chatId, message);
                })
                .catch((err: unknown) =>
                    log.debug('thread not read', describeError(err)),
                );
        });
        return () => {
            active = false;
            stop();
            for (const timer of timers) window.clearTimeout(timer);
        };
    }, [chatsAPI, getLogger, signedIn, subscribe, userId, workspaceId]);

    // The product's name, as the page's title says it, without a workspace.
    const title = workspace?.name || 'BusyPeople';
    const show = useCallback(
        (id: string, body: string, path: null | string) => {
            setQueue((q) => q.filter((n) => n.id !== id));
            // Back in the page meanwhile: the bell says it.
            if (!body || focus.current()) return;
            notify({ body, path: path ?? undefined, title });
        },
        [notify, title],
    );
    const showChat = useCallback(
        (id: string, notification: ISystemNotification | null) => {
            setBursts((b) => b.filter((burst) => burst.id !== id));
            // Back in the page meanwhile: the chat says it.
            if (!notification || focus.current()) return;
            notify(notification);
        },
        [notify],
    );

    return (
        <>
            {queue.map((n) => (
                <NotificationText
                    key={n.id}
                    notification={n}
                    onText={(text, path) => show(n.id, text, path)}
                />
            ))}
            {bursts.map((burst) => (
                <ChatBurstText
                    burst={burst}
                    chatName={chatName}
                    key={burst.id}
                    onText={(notification) => showChat(burst.id, notification)}
                />
            ))}
        </>
    );
}

/**
 * A chat's new messages, worded for one notification, given once to
 * `onText` and rendering nothing:
 * - the chat's name as its title, and the page of the last message (its
 *   thread, for a reply);
 * - one message: "<author>: <text>", its text plain and cut; in a private
 *   chat, decrypted with the keys at hand, else "New message" (never what
 *   the server holds);
 * - several: "3 new messages";
 * - `reply`, when the member may post in the chat now (open, not
 *   read-only for them, encryption ready in a private chat): answers the
 *   last message in its thread (started if none; a thread reply's: that
 *   thread), then marks the chat read up to it (a thread reply's: its
 *   thread).
 *
 * Only reactions (private chats) give nothing. Given once the names it
 * holds are read, or after a few seconds.
 */
function ChatBurstText({
    burst,
    chatName,
    onText,
}: {
    burst: IChatBurst;
    chatName: (chat: Chat) => string;
    onText: (notification: ISystemNotification | null) => void;
}) {
    const { __, __n } = useI18N();
    const { chats: chatsAPI, workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const memberName = useMemberName();
    const privateChats = usePrivateChats();
    const { chatState, open } = privateChats;
    const { markRead, markThreadRead, workspaceAdmin } = useChats();
    const { restricted } = useWorkHours();
    const { readOnly } = useWorkspaceState();
    const postMessage = usePostMessage();
    // Read when replying: loaded by then, most likely.
    const emoji = useEmoji();
    const emojiRef = useRef(emoji);
    useEffect(() => {
        emojiRef.current = emoji;
    }, [emoji]);
    const { chat } = burst;
    const isPrivate = chat.visibility === 'private';
    // Posting in it now, as its composer would be offered.
    const canReply =
        !readOnly &&
        chatPermissions(chat, {
            outsideWorkHours: restricted.chat,
            workspaceAdmin,
        }).write &&
        (!isPrivate || chatState(chat.id) === 'ready');

    // Each message's text: null when it can't be read here.
    const texts = burst.messages.flatMap((message): (null | string)[] => {
        if (chat.visibility !== 'private') return [message.body ?? ''];
        const opened = open(chat.id, {
            ciphertext: message.ciphertext,
            epoch: message.epoch,
            generation: message.generation,
            id: message.id,
            user: message.author,
        });
        if (!('content' in opened)) return [null];
        // Only a reaction to another message: not a new message.
        if (opened.content.reaction) return [];
        return [opened.content.body];
    });
    const single = texts.length === 1;
    const text = single ? texts[0] : null;
    const last = burst.messages[burst.messages.length - 1];
    // useMembers looks them up by value: a new array each render is fine.
    const ids =
        single && text !== null && last.author
            ? [last.author, ...mentionedIds(text)]
            : [];
    const members = useMembers(api, workspace?.id, ids);
    const pending = ids.some((id) => members[id] === undefined);

    let notification: ISystemNotification | null = null;
    if (texts.length > 0) {
        const nameOf = (id: string) => memberName(members[id]);
        const preview = text === null ? '' : messagePreview(text, nameOf);
        const root = last.thread_root ?? undefined;
        // Answered in the thread of the message it is about, as "reply in
        // thread": a thread reply's own, or the one it starts.
        const thread = root ?? last.id;
        const reply = async (typed: string) => {
            const trimmed = typed.trim();
            if (!trimmed) throw new Error('empty message');
            // As the composer sends it: `:tada:` as its emoji.
            const catalog = emojiRef.current?.catalog;
            const body = catalog ? nativeShortcodes(trimmed, catalog) : trimmed;
            await postMessage(
                chat.id,
                newMessageId(),
                body,
                {},
                isPrivate
                    ? {
                          recover: () => privateChats.recover(chat.id),
                          seal: (id, sealedBody) =>
                              privateChats.seal(chat.id, id, {
                                  body: sealedBody,
                              }),
                          thread,
                      }
                    : { thread },
            );
            // Answered, so read: the chat up to the message (a thread
            // reply's: its thread, the chat's other messages unseen).
            // Sent either way: a failure here is only logged.
            const workspaceId = workspace?.id;
            if (!workspaceId) return;
            try {
                if (root) {
                    await chatsAPI.chatsIdThreadsMessageIdReadPost(
                        workspaceId,
                        chat.id,
                        root,
                        { seq: last.seq },
                    );
                    markThreadRead();
                } else {
                    const res = await chatsAPI.chatsIdReadPost(
                        workspaceId,
                        chat.id,
                        { seq: last.seq },
                    );
                    markRead(chat.id, res.data.last_read_seq);
                }
            } catch (err) {
                getLogger(
                    '@busypeople/ui/components/ui/system-notifications',
                ).debug('chat not marked read', describeError(err));
            }
        };
        notification = {
            body: !single
                ? __n(
                      '%d new message',
                      '%d new messages',
                      texts.length,
                      texts.length,
                  )
                : preview && last.author
                  ? __('%1$s: %2$s', nameOf(last.author), preview)
                  : __('New message'),
            path: root
                ? `/chats/${chat.id}?message=${root}&thread=${root}`
                : `/chats/${chat.id}?message=${last.id}`,
            title: chatName(chat),
            ...(canReply ? { reply } : {}),
        };
    }

    const given = useRef(false);
    const latest = useRef(notification);
    const callback = useRef(onText);
    useEffect(() => {
        latest.current = notification;
        callback.current = onText;
    });
    useEffect(() => {
        if (given.current || pending) return;
        given.current = true;
        callback.current(latest.current);
    });
    useEffect(() => {
        const timer = window.setTimeout(() => {
            if (given.current) return;
            given.current = true;
            callback.current(latest.current);
        }, NAMES_WAIT);
        return () => window.clearTimeout(timer);
    }, []);
    return null;
}
