import { useState } from 'react';

import type { IChatUnread } from '@busypeople/lib/chats/unread';
import type { IRealtimeFrame } from '@busypeople/lib/realtime/client';
import type {
    ChatsApi,
    ChatsChatOutput as Chat,
    ChatsMessageOutput as ChatMessage,
    NotificationsApi,
    WorkspacesApi,
} from '@busypeople/server/client/api';
import type { Notification } from '@busypeople/ui/components/notification-item';
import { SystemNotifications } from '@busypeople/ui/components/system-notifications';
import type { ISystemNotification } from '@busypeople/ui/components/system-notifications';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import AuthContext from '@busypeople/ui/hooks/auth/context';
import authDefault from '@busypeople/ui/hooks/auth/default';
import ChatsContext from '@busypeople/ui/hooks/chats/context';
import chatsDefault from '@busypeople/ui/hooks/chats/default';
import NotificationsContext from '@busypeople/ui/hooks/notifications/context';
import PrivateChatsContext, {
    type ISealedMessage,
    type OpenResult,
    type PrivateChatState,
} from '@busypeople/ui/hooks/private-chats/context';
import privateChatsDefault from '@busypeople/ui/hooks/private-chats/default';
import RealtimeContext from '@busypeople/ui/hooks/realtime/context';
import realtimeDefault from '@busypeople/ui/hooks/realtime/default';
import ReferencesContext from '@busypeople/ui/hooks/references/context';
import referencesDefault from '@busypeople/ui/hooks/references/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor } from 'storybook/test';

const WORKSPACE = 'w-system-notifications';
// Ids as the server makes them: mentions are `<@uuid>`.
const ME = '01900000-0000-7000-8000-0000000000e1';
const ADA = '01900000-0000-7000-8000-0000000000a1';

/** What the server lists as the newest unread notifications. */
let unreadList: Notification[] = [];

const notificationsGet = fn(async () => ({ data: { list: unreadList } }));
const notify = fn();
const setBadge = fn();
const listeners = new Set<(frame: IRealtimeFrame) => void>();

/** Whether the member follows a thread: its root counts unread replies. */
const threadGet = fn(async (_w: string, _c: string, root: string) => ({
    data: {
        replies: [],
        root: { id: root, unread_replies: root === 'followed' ? 1 : 0 },
    },
}));

/** The server takes a posted message (seq 500). */
const messagesPost = fn(
    async (_w: string, chat: string, input: Record<string, unknown>) => ({
        data: { ...input, author: ME, chat, seq: 500 },
    }),
);
/** The chats list told the member read a chat, or a thread. */
const markRead = fn();
const markThreadRead = fn();
/** The server moves the member's read position (in a chat, a thread). */
const readPost = fn(
    async (_w: string, _chat: string, input: { seq: number }) => ({
        data: { last_read_seq: input.seq },
    }),
);
const threadReadPost = fn(async () => ({ data: {} }));
/** A message's seq, from its id (`m<seq>`, as `posted` makes them). */
const seqOf = (id: string) => Number(id.slice(1));
/** A private chat's message, encrypted. */
const seal = fn(async () => ({
    ciphertext: 'sealed-reply',
    epoch: 3,
    generation: 1,
}));
/** Where this device stands in a private chat: `locked` isn't ready. */
const chatState = (chat: string): PrivateChatState =>
    chat === 'locked' ? 'waiting' : 'ready';

const membersBatchGet = async (_w: string, ids?: string[]) => ({
    data: {
        list: (ids ?? []).map((id) => ({
            account: 'active',
            first_name: id === ADA ? 'Ada' : 'Someone',
            is_admin: false,
            kind: 'person',
            last_name: id === ADA ? 'Lovelace' : 'Else',
            removed: false,
            since: '2026-01-01T00:00:00Z',
            user_id: id,
        })),
    },
});

/** The server tells the member they were notified. */
function notified() {
    for (const listener of listeners) {
        listener({
            data: { kind: 'document.mention' },
            type: 'notification',
            workspace: WORKSPACE,
        });
    }
}

let seq = 100;

/** A message posted in a chat, as its realtime frame brings it. */
function posted(chat: string, message: Partial<ChatMessage> = {}) {
    seq++;
    const data = {
        author: ADA,
        body: 'Hello',
        chat,
        created_at: new Date().toISOString(),
        id: `m${seq}`,
        kind: 'text',
        seq,
        ...message,
    };
    for (const listener of listeners) {
        listener({
            chat,
            data: { data, seq, type: 'message.created' },
            type: 'chat.event',
            workspace: WORKSPACE,
        });
    }
    return data.id;
}

function mention(id: string, actor: string): Notification {
    return {
        actor,
        created_at: new Date().toISOString(),
        data: { block: 'b1', document: 'd1' },
        id,
        kind: 'document.mention',
        read_at: null,
    };
}

const membership = (notify: string, muted = false) =>
    ({ muted, notify }) as Chat['membership'];

// `team`, `vault` (private), `locked` (private, encryption not ready
// here) and `archive` (archived) say whether they're open, for a reply.
const CHATS = new Map<string, Chat>(
    (
        [
            ['general', 'channel', 'public', membership('all')],
            ['quiet', 'channel', 'public', membership('all', true)],
            ['mentions', 'channel', 'public', membership('mentions')],
            ['secret', 'group', 'private', membership('all')],
            ['team', 'channel', 'public', membership('all'), 'open'],
            ['vault', 'group', 'private', membership('all'), 'open'],
            ['locked', 'group', 'private', membership('all'), 'open'],
            ['archive', 'channel', 'public', membership('all'), 'archived'],
        ] as const
    ).map(([id, kind, visibility, m, state]) => [
        id,
        {
            id,
            kind,
            membership: m,
            name: id,
            state,
            visibility,
        } as unknown as Chat,
    ]),
);

const counts = (chat: string, c: Partial<IChatUnread>): IChatUnread => ({
    chat,
    last_read_seq: 10,
    last_seq: 14,
    mentions: 0,
    threads: 0,
    unread: 0,
    ...c,
});

const CHAT_UNREAD = new Map<string, IChatUnread>([
    ['general', counts('general', { threads: 1, unread: 3 })],
    ['quiet', counts('quiet', { mentions: 2, unread: 4 })],
    ['mentions', counts('mentions', { mentions: 1, unread: 5 })],
    // Seq 12 only carries a reaction.
    ['secret', counts('secret', { unread: 2 })],
]);

const REACTION_SEQS = new Map([['secret', new Set([12])]]);

/** A private chat's messages, as the keys at hand open them. */
const open = (_chat: string, message: ISealedMessage): OpenResult => {
    if (message.ciphertext === 'sealed') {
        return { content: { body: 'The plan' } };
    }
    if (message.ciphertext === 'reaction') {
        return {
            content: {
                body: '',
                reaction: { emoji: '👍', message: 'm1', on: true },
            },
        };
    }
    return { failure: 'missing-key' };
};

const LinkStub = ({ children }: { children: React.ReactNode }) => children;

// One of each for all, as in the app: another one reads everything again.
const api = {
    ...apiDefault,
    chats: {
        chatsIdMessagesMessageIdThreadGet: threadGet,
        chatsIdMessagesPost: messagesPost,
        chatsIdReadPost: readPost,
        chatsIdThreadsMessageIdReadPost: threadReadPost,
    } as unknown as ChatsApi,
    notifications: { notificationsGet } as unknown as NotificationsApi,
    ready: true,
    workspaces: {
        workspacesMembersBatchGet: membersBatchGet,
    } as unknown as WorkspacesApi,
};

const realtime: typeof realtimeDefault = {
    ...realtimeDefault,
    subscribe: (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
    },
};

/**
 * The providers it reads, with buttons changing the unread count, signing
 * out, taking it away, and putting the window in the background. `chats`: with the chats above.
 */
function Harness({
    chats = false,
    focused,
    readOnly = false,
}: {
    chats?: boolean;
    focused: boolean;
    /** A read-only workspace. */
    readOnly?: boolean;
}) {
    const [unread, setUnread] = useState(2);
    const [signedIn, setSignedIn] = useState(true);
    const [mounted, setMounted] = useState(true);
    const [away, setAway] = useState(false);
    const references = {
        ...referencesDefault,
        active: true,
        get: ((kind: string) =>
            kind === 'document'
                ? { name: 'Specs' }
                : kind === 'member'
                  ? { first_name: 'Ada' }
                  : kind === 'task'
                    ? { name: 'Ship it', number: 42 }
                    : kind === 'project'
                      ? { name: 'Website', slug: 'website' }
                      : undefined) as typeof referencesDefault.get,
        href: ((kind: string, id: string) =>
            kind === 'document'
                ? `/docs/${id}`
                : kind === 'task' || kind === 'project'
                  ? `/${kind}/${id}`
                  : null) as typeof referencesDefault.href,
        linkComponent: LinkStub,
    };
    const content = (
        <>
            <button type="button" onClick={() => setUnread((n) => n + 1)}>
                One more
            </button>
            <button type="button" onClick={() => setUnread(0)}>
                All read
            </button>
            <button type="button" onClick={() => setSignedIn(false)}>
                Sign out
            </button>
            <button type="button" onClick={() => setMounted(false)}>
                Leave
            </button>
            <button type="button" onClick={() => setAway(true)}>
                Background
            </button>
            {mounted && (
                <SystemNotifications
                    chatName={(chat) => `#${chat.name}`}
                    hasFocus={() => focused && !away}
                    notify={notify}
                    setBadge={setBadge}
                />
            )}
        </>
    );
    return (
        <APIContext.Provider value={api}>
            <AuthContext.Provider
                value={{
                    ...authDefault,
                    ready: true,
                    signedIn,
                    user: signedIn
                        ? ({ id: ME } as typeof authDefault.user)
                        : undefined,
                }}
            >
                <WorkspaceContext.Provider
                    value={{
                        ready: true,
                        state: readOnly ? 'read_only' : 'active',
                        workspace: { id: WORKSPACE, name: 'Acme' } as Workspace,
                    }}
                >
                    <RealtimeContext.Provider value={realtime}>
                        <ChatsContext.Provider
                            value={{
                                ...chatsDefault,
                                chats: chats ? CHATS : new Map(),
                                markRead,
                                markThreadRead,
                                reactionSeqs: REACTION_SEQS,
                                unread: chats ? CHAT_UNREAD : new Map(),
                            }}
                        >
                            <PrivateChatsContext.Provider
                                value={{
                                    ...privateChatsDefault,
                                    chatState,
                                    open,
                                    seal,
                                }}
                            >
                                <NotificationsContext.Provider
                                    value={{
                                        markRead: async () => undefined,
                                        refresh: () => undefined,
                                        unread,
                                        version: 0,
                                    }}
                                >
                                    <ReferencesContext.Provider
                                        value={references}
                                    >
                                        {content}
                                    </ReferencesContext.Provider>
                                </NotificationsContext.Provider>
                            </PrivateChatsContext.Provider>
                        </ChatsContext.Provider>
                    </RealtimeContext.Provider>
                </WorkspaceContext.Provider>
            </AuthContext.Provider>
        </APIContext.Provider>
    );
}

const meta: Meta<typeof Harness> = {
    args: { chats: false, focused: false },
    beforeEach: () => {
        unreadList = [];
        listeners.clear();
        notificationsGet.mockClear();
        markRead.mockClear();
        markThreadRead.mockClear();
        messagesPost.mockClear();
        readPost.mockClear();
        threadReadPost.mockClear();
        notify.mockClear();
        seal.mockClear();
        setBadge.mockClear();
        threadGet.mockClear();
    },
    component: Harness,
    title: 'UI/SystemNotifications',
};

export default meta;
type Story = StoryObj<typeof Harness>;

/** Both subscriptions in place: the bell's and the chats'. */
const SUBSCRIBED = 2;

/** Messages of a chat are gathered a few seconds before they show. */
const BURST = { timeout: 6000 };

/** Past the gathering of a burst of frames, and the read after it. */
const afterFrames = () => new Promise((resolve) => setTimeout(resolve, 600));

/** Long enough for a burst to have shown, had there been one. */
const afterBurst = () => new Promise((resolve) => setTimeout(resolve, 3600));

/**
 * The app's icon shows the unread count as it changes, and nothing once
 * signed out or the workspace left.
 */
export const BadgeFollowsUnread: Story = {
    play: async ({ canvas }) => {
        await waitFor(() => expect(setBadge).toHaveBeenLastCalledWith(2));
        await userEvent.click(canvas.getByRole('button', { name: 'One more' }));
        await waitFor(() => expect(setBadge).toHaveBeenLastCalledWith(3));
        await userEvent.click(canvas.getByRole('button', { name: 'All read' }));
        await waitFor(() => expect(setBadge).toHaveBeenLastCalledWith(0));
        await userEvent.click(canvas.getByRole('button', { name: 'One more' }));
        await waitFor(() => expect(setBadge).toHaveBeenLastCalledWith(1));
        await userEvent.click(canvas.getByRole('button', { name: 'Sign out' }));
        await waitFor(() => expect(setBadge).toHaveBeenLastCalledWith(0));
    },
};

/** The workspace left (the layout gone): no count on the icon. */
export const BadgeClearedOnLeave: Story = {
    play: async ({ canvas }) => {
        await waitFor(() => expect(setBadge).toHaveBeenLastCalledWith(2));
        await userEvent.click(canvas.getByRole('button', { name: 'Leave' }));
        await waitFor(() => expect(setBadge).toHaveBeenLastCalledWith(0));
    },
};

/**
 * The chats add to the bell's 2 what their sidebar badges count: #general
 * its 3 messages and its followed thread, #quiet (muted) nothing,
 * #mentions (mentions only) its mention, the private #secret its unread
 * message but not the one only carrying a reaction: 2 + 4 + 0 + 1 + 1.
 */
export const BadgeCountsChats: Story = {
    args: { chats: true },
    play: async () => {
        await waitFor(() => expect(setBadge).toHaveBeenLastCalledWith(8));
    },
};

/**
 * In the background, a new notification shows outside the page, worded as
 * the bell words it, the workspace as its title, opening its page. Those
 * unread before are not shown again.
 */
export const NotifiesWhenUnfocused: Story = {
    beforeEach: () => {
        unreadList = [mention('old', 'u1')];
    },
    play: async () => {
        // The ones there before are read once, at the start.
        await waitFor(() => expect(notificationsGet).toHaveBeenCalledTimes(1));
        await waitFor(() => expect(listeners.size).toBe(SUBSCRIBED));
        // Read before the list changed: wait for it to be kept.
        await new Promise((resolve) => setTimeout(resolve, 50));
        unreadList = [mention('new', 'u1'), ...unreadList];
        notified();
        await waitFor(() =>
            expect(notify).toHaveBeenCalledWith({
                body: 'Ada mentioned you in Specs',
                path: '/docs/d1#block-b1',
                title: 'Acme',
            }),
        );
        await expect(notify).toHaveBeenCalledTimes(1);
    },
};

/** Tasks assigned: one names it and opens it, several name their project. */
export const TasksAssignedNotify: Story = {
    play: async () => {
        await waitFor(() => expect(notificationsGet).toHaveBeenCalledTimes(1));
        await waitFor(() => expect(listeners.size).toBe(SUBSCRIBED));
        await new Promise((resolve) => setTimeout(resolve, 50));
        const assigned = (id: string, tasks: string[]): Notification => ({
            ...mention(id, 'u1'),
            data: { project: 'p1', tasks },
            kind: 'task.assigned',
        });
        unreadList = [assigned('one', ['t1']), assigned('bulk', ['t1', 't2'])];
        notified();
        await waitFor(() => expect(notify).toHaveBeenCalledTimes(2));
        await expect(notify).toHaveBeenCalledWith({
            body: 'Ada assigned you #42 Ship it',
            path: '/task/t1',
            title: 'Acme',
        });
        await expect(notify).toHaveBeenCalledWith({
            body: 'Ada assigned you 2 tasks in Website',
            path: '/project/p1',
            title: 'Acme',
        });
    },
};

/** The page has the focus: the bell says it, nothing shows outside. */
export const NotWhenFocused: Story = {
    args: { focused: true },
    play: async () => {
        await waitFor(() => expect(listeners.size).toBe(SUBSCRIBED));
        unreadList = [mention('new', 'u1')];
        notified();
        await afterFrames();
        await expect(notify).not.toHaveBeenCalled();
    },
};

/** At a time of the day, for the order they came in. */
const at = (time: string, n: Notification): Notification => ({
    ...n,
    created_at: `2026-12-23T${time}Z`,
});

/** The ones there before are read, and kept. */
const started = async () => {
    await waitFor(() => expect(notificationsGet).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(listeners.size).toBe(SUBSCRIBED));
    await new Promise((resolve) => setTimeout(resolve, 50));
};

/** Said by the bell while the page had the focus: never shown later. */
export const NotLaterWhenSeenFocused: Story = {
    args: { focused: true },
    play: async ({ canvas }) => {
        await started();
        const a = at('10:00:00', mention('a', 'u1'));
        unreadList = [a];
        notified();
        await afterFrames();
        await expect(notify).not.toHaveBeenCalled();

        await userEvent.click(
            canvas.getByRole('button', { name: 'Background' }),
        );
        // Its frame again, as the server replays them after a cut.
        notified();
        await afterFrames();
        await expect(notify).not.toHaveBeenCalled();

        const b = {
            ...at('10:05:00', mention('b', 'u1')),
            data: { block: 'b2', document: 'd2' },
        };
        unreadList = [b, a];
        notified();
        await waitFor(() => expect(notify).toHaveBeenCalled());
        await afterFrames();
        await expect(notify).toHaveBeenCalledTimes(1);
        await expect(notify).toHaveBeenCalledWith(
            expect.objectContaining({ path: '/docs/d2#block-b2' }),
        );
    },
};

/**
 * Only the newest are read: older ones come up in the list once those are
 * read in the bell, and aren't new.
 */
export const NotOlderOnesComingUp: Story = {
    beforeEach: () => {
        unreadList = [at('10:00:00', mention('known', 'u1'))];
    },
    play: async () => {
        await started();
        unreadList = [at('08:00:00', mention('older', 'u1'))];
        notified();
        await afterFrames();
        await expect(notificationsGet).toHaveBeenCalledTimes(2);
        await expect(notify).not.toHaveBeenCalled();
    },
};

/**
 * One the server refreshes (a followed page changed again: the same one,
 * unread, with a new date) is new again.
 */
export const RefreshedNotifiesAgain: Story = {
    beforeEach: () => {
        unreadList = [at('10:00:00', mention('page', 'u1'))];
    },
    play: async () => {
        await started();
        unreadList = [at('11:00:00', mention('page', 'u1'))];
        notified();
        await waitFor(() => expect(notify).toHaveBeenCalledTimes(1));
        notified();
        await afterFrames();
        await expect(notify).toHaveBeenCalledTimes(1);
    },
};

/** What the member did themselves never notifies them. */
export const NotForOwnActions: Story = {
    play: async () => {
        await waitFor(() => expect(notificationsGet).toHaveBeenCalledTimes(1));
        await waitFor(() => expect(listeners.size).toBe(SUBSCRIBED));
        unreadList = [mention('mine', ME)];
        notified();
        await waitFor(() => expect(notificationsGet).toHaveBeenCalledTimes(2));
        await new Promise((resolve) => setTimeout(resolve, 200));
        await expect(notify).not.toHaveBeenCalled();
    },
};

/**
 * A chat message in the background: the chat's name as its title, the
 * author and the plain text as its body, opening the message.
 */
export const ChatMessageNotifies: Story = {
    args: { chats: true },
    play: async () => {
        await waitFor(() => expect(listeners.size).toBe(SUBSCRIBED));
        const id = posted('general', {
            body: `**Hi** <@${ADA}>, see [this](https://x.test)`,
        });
        await waitFor(
            () =>
                expect(notify).toHaveBeenCalledWith({
                    body: 'Ada Lovelace: Hi @Ada Lovelace, see this',
                    path: `/chats/general?message=${id}`,
                    title: '#general',
                }),
            BURST,
        );
    },
};

/**
 * Nothing for the member's own message, a muted chat, a chat notifying
 * mentions only without one, a reply in a thread they don't follow, a
 * deleted or a system message. Then a mention there, and a reply in a
 * followed thread, do notify.
 */
export const ChatRules: Story = {
    args: { chats: true },
    play: async () => {
        await waitFor(() => expect(listeners.size).toBe(SUBSCRIBED));
        posted('general', { author: ME });
        posted('quiet', { mentions: [ME] });
        posted('mentions');
        posted('general', { thread_root: 'other' });
        posted('general', { deleted_at: new Date().toISOString() });
        posted('general', { kind: 'system' });
        await waitFor(() => expect(threadGet).toHaveBeenCalledTimes(1));
        await afterBurst();
        await expect(notify).not.toHaveBeenCalled();

        posted('mentions', { body: `Look <@${ME}>`, mentions: [ME] });
        await waitFor(
            () =>
                expect(notify).toHaveBeenCalledWith(
                    expect.objectContaining({ title: '#mentions' }),
                ),
            BURST,
        );
        posted('general', { body: 'A reply', thread_root: 'followed' });
        await waitFor(
            () =>
                expect(notify).toHaveBeenCalledWith({
                    body: 'Ada Lovelace: A reply',
                    path: '/chats/general?message=followed&thread=followed',
                    title: '#general',
                }),
            BURST,
        );
    },
};

/** The page has the focus: the chat says it, nothing shows outside. */
export const ChatNotWhenFocused: Story = {
    args: { chats: true, focused: true },
    play: async () => {
        await waitFor(() => expect(listeners.size).toBe(SUBSCRIBED));
        posted('general');
        await afterBurst();
        await expect(notify).not.toHaveBeenCalled();
    },
};

/** Messages of a chat close together: one notification, counting them. */
export const ChatBurst: Story = {
    args: { chats: true },
    play: async () => {
        await waitFor(() => expect(listeners.size).toBe(SUBSCRIBED));
        posted('general');
        posted('general');
        posted('general');
        await waitFor(
            () =>
                expect(notify).toHaveBeenCalledWith(
                    expect.objectContaining({
                        body: '3 new messages',
                        title: '#general',
                    }),
                ),
            BURST,
        );
        await expect(notify).toHaveBeenCalledTimes(1);
    },
};

/**
 * A private chat: decrypted with the keys at hand; without them "New
 * message", never what the server holds; a reaction alone, nothing.
 */
export const PrivateChat: Story = {
    args: { chats: true },
    play: async () => {
        await waitFor(() => expect(listeners.size).toBe(SUBSCRIBED));
        posted('secret', { body: '', ciphertext: 'reaction' });
        await afterBurst();
        await expect(notify).not.toHaveBeenCalled();

        posted('secret', { body: '', ciphertext: 'sealed' });
        await waitFor(
            () =>
                expect(notify).toHaveBeenCalledWith(
                    expect.objectContaining({
                        body: 'Ada Lovelace: The plan',
                        title: '#secret',
                    }),
                ),
            BURST,
        );
        posted('secret', { body: '', ciphertext: 'c2VjcmV0' });
        await waitFor(
            () =>
                expect(notify).toHaveBeenLastCalledWith(
                    expect.objectContaining({ body: 'New message' }),
                ),
            BURST,
        );
    },
};

/** The notification shown for a chat, once its burst is worded. */
async function shownFor(title: string): Promise<ISystemNotification> {
    await waitFor(
        () =>
            expect(notify).toHaveBeenCalledWith(
                expect.objectContaining({ title }),
            ),
        BURST,
    );
    return notify.mock.lastCall![0] as ISystemNotification;
}

/**
 * Answered from the notification, in a public chat: in the thread of the
 * message it is about (started by the reply), the text as its body,
 * trimmed as the composer sends it. The path still opens the message.
 * Then the chat is read up to it, once sent.
 */
export const ReplyInChat: Story = {
    args: { chats: true },
    play: async () => {
        await waitFor(() => expect(listeners.size).toBe(SUBSCRIBED));
        const id = posted('team');
        const shown = await shownFor('#team');
        await expect(shown.path).toBe(`/chats/team?message=${id}`);
        await shown.reply!('  On it  ');
        await expect(messagesPost).toHaveBeenCalledWith(
            WORKSPACE,
            'team',
            expect.objectContaining({ body: 'On it', thread_root: id }),
        );
        const sent = messagesPost.mock.lastCall![2];
        await expect(sent.id).toEqual(expect.any(String));
        await expect(sent.id).not.toBe(id);
        await expect(sent.ciphertext).toBeUndefined();
        await expect(readPost).toHaveBeenCalledWith(WORKSPACE, 'team', {
            seq: seqOf(id),
        });
        await expect(markRead).toHaveBeenCalledWith('team', seqOf(id));
        await expect(threadReadPost).not.toHaveBeenCalled();
        await expect(readPost.mock.invocationCallOrder[0]).toBeGreaterThan(
            messagesPost.mock.invocationCallOrder[0],
        );
        // Nothing to send: refused.
        await expect(shown.reply!('   ')).rejects.toThrow();
        await expect(messagesPost).toHaveBeenCalledTimes(1);
    },
};

/**
 * In a private chat: sealed, the server given no body, in the message's
 * thread.
 */
export const ReplyInPrivateChat: Story = {
    args: { chats: true },
    play: async () => {
        await waitFor(() => expect(listeners.size).toBe(SUBSCRIBED));
        const id = posted('vault', { body: '', ciphertext: 'sealed' });
        const shown = await shownFor('#vault');
        await shown.reply!('On it');
        await expect(seal).toHaveBeenCalledWith('vault', expect.any(String), {
            body: 'On it',
        });
        await expect(messagesPost).toHaveBeenCalledWith(
            WORKSPACE,
            'vault',
            expect.objectContaining({
                body: '',
                ciphertext: 'sealed-reply',
                epoch: 3,
                generation: 1,
                thread_root: id,
            }),
        );
        // Sealed under the id it's posted with.
        await expect(messagesPost.mock.lastCall![2].id).toBe(
            (seal.mock.lastCall as unknown as [string, string])[1],
        );
    },
};

/**
 * A thread reply's notification answers in its thread, and reads the
 * thread up to it, not the chat (its other messages unseen).
 */
export const ReplyInThread: Story = {
    args: { chats: true },
    play: async () => {
        await waitFor(() => expect(listeners.size).toBe(SUBSCRIBED));
        const id = posted('team', {
            body: 'A reply',
            thread_root: 'followed',
        });
        const shown = await shownFor('#team');
        await shown.reply!('On it');
        await expect(messagesPost).toHaveBeenCalledWith(
            WORKSPACE,
            'team',
            expect.objectContaining({ body: 'On it', thread_root: 'followed' }),
        );
        await expect(threadReadPost).toHaveBeenCalledWith(
            WORKSPACE,
            'team',
            'followed',
            { seq: seqOf(id) },
        );
        await expect(markThreadRead).toHaveBeenCalled();
        // The chat's own read position doesn't move for a thread.
        await expect(readPost).not.toHaveBeenCalled();
        await expect(markRead).not.toHaveBeenCalled();
    },
};

/**
 * Several messages in one notification ("3 new messages"): answered in
 * the thread of the last one, the one it opens.
 */
export const ReplyToBurst: Story = {
    args: { chats: true },
    play: async () => {
        await waitFor(() => expect(listeners.size).toBe(SUBSCRIBED));
        posted('team');
        posted('team');
        const last = posted('team');
        const shown = await shownFor('#team');
        await expect(shown.body).toBe('3 new messages');
        await expect(shown.path).toBe(`/chats/team?message=${last}`);
        await shown.reply!('On it');
        await expect(messagesPost).toHaveBeenCalledWith(
            WORKSPACE,
            'team',
            expect.objectContaining({ body: 'On it', thread_root: last }),
        );
        // Read up to the last: the others are before it.
        await expect(readPost).toHaveBeenCalledWith(WORKSPACE, 'team', {
            seq: seqOf(last),
        });
    },
};

/**
 * Sent, but marking the chat read failed: the reply still resolves (the
 * message is there), the chats list left as it was.
 */
export const ReplyReadFails: Story = {
    args: { chats: true },
    play: async () => {
        await waitFor(() => expect(listeners.size).toBe(SUBSCRIBED));
        posted('team');
        const shown = await shownFor('#team');
        readPost.mockRejectedValueOnce(new Error('offline'));
        await expect(shown.reply!('On it')).resolves.toBeUndefined();
        await expect(messagesPost).toHaveBeenCalledOnce();
        await expect(markRead).not.toHaveBeenCalled();
    },
};

/** Refused by the server: the reply rejects, nothing marked read. */
export const ReplyRefused: Story = {
    args: { chats: true },
    play: async () => {
        await waitFor(() => expect(listeners.size).toBe(SUBSCRIBED));
        posted('team');
        const shown = await shownFor('#team');
        messagesPost.mockRejectedValueOnce(new Error('refused'));
        await expect(shown.reply!('On it')).rejects.toThrow('refused');
        await expect(readPost).not.toHaveBeenCalled();
        await expect(markRead).not.toHaveBeenCalled();
    },
};

/**
 * No reply where the member can't post now: an archived chat, a private
 * chat whose encryption isn't ready here; nor the bell's notifications.
 */
export const NoReplyWhereNotPosting: Story = {
    args: { chats: true },
    beforeEach: () => {
        unreadList = [];
    },
    play: async () => {
        await waitFor(() => expect(listeners.size).toBe(SUBSCRIBED));
        posted('archive');
        posted('locked', { body: '', ciphertext: 'sealed' });
        await shownFor('#archive');
        await shownFor('#locked');
        await new Promise((resolve) => setTimeout(resolve, 50));
        unreadList = [mention('new', 'u1')];
        notified();
        await waitFor(() =>
            expect(notify).toHaveBeenCalledWith(
                expect.objectContaining({ title: 'Acme' }),
            ),
        );
        for (const [shown] of notify.mock.calls) {
            await expect((shown as ISystemNotification).reply).toBeUndefined();
        }
    },
};

/** A read-only workspace: no reply, even in an open chat. */
export const NoReplyInReadOnlyWorkspace: Story = {
    args: { chats: true, readOnly: true },
    play: async () => {
        await waitFor(() => expect(listeners.size).toBe(SUBSCRIBED));
        posted('team');
        const shown = await shownFor('#team');
        await expect(shown.reply).toBeUndefined();
    },
};
