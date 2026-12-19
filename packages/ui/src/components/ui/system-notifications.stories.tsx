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

const CHATS = new Map<string, Chat>(
    (
        [
            ['general', 'channel', 'public', membership('all')],
            ['quiet', 'channel', 'public', membership('all', true)],
            ['mentions', 'channel', 'public', membership('mentions')],
            ['secret', 'group', 'private', membership('all')],
        ] as const
    ).map(([id, kind, visibility, m]) => [
        id,
        { id, kind, membership: m, name: id, visibility } as unknown as Chat,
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

/**
 * The providers it reads, with buttons changing the unread count, signing
 * out, and taking it away. `chats`: with the chats above.
 */
function Harness({
    chats = false,
    focused,
}: {
    chats?: boolean;
    focused: boolean;
}) {
    const [unread, setUnread] = useState(2);
    const [signedIn, setSignedIn] = useState(true);
    const [mounted, setMounted] = useState(true);
    const api = {
        ...apiDefault,
        chats: {
            chatsIdMessagesMessageIdThreadGet: threadGet,
        } as unknown as ChatsApi,
        notifications: { notificationsGet } as unknown as NotificationsApi,
        ready: true,
        workspaces: {
            workspacesMembersBatchGet: membersBatchGet,
        } as unknown as WorkspacesApi,
    };
    const references = {
        ...referencesDefault,
        active: true,
        get: ((kind: string) =>
            kind === 'document'
                ? { name: 'Specs' }
                : kind === 'member'
                  ? { first_name: 'Ada' }
                  : undefined) as typeof referencesDefault.get,
        href: ((kind: string, id: string) =>
            kind === 'document'
                ? `/docs/${id}`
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
            {mounted && (
                <SystemNotifications
                    chatName={(chat) => `#${chat.name}`}
                    hasFocus={() => focused}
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
                        workspace: { id: WORKSPACE, name: 'Acme' } as Workspace,
                    }}
                >
                    <RealtimeContext.Provider
                        value={{
                            ...realtimeDefault,
                            subscribe: (listener) => {
                                listeners.add(listener);
                                return () => listeners.delete(listener);
                            },
                        }}
                    >
                        <ChatsContext.Provider
                            value={{
                                ...chatsDefault,
                                chats: chats ? CHATS : new Map(),
                                reactionSeqs: REACTION_SEQS,
                                unread: chats ? CHAT_UNREAD : new Map(),
                            }}
                        >
                            <PrivateChatsContext.Provider
                                value={{ ...privateChatsDefault, open }}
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
        notify.mockClear();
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
        unreadList = [mention('new', 'u1'), mention('old', 'u1')];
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

/** The page has the focus: the bell says it, nothing shows outside. */
export const NotWhenFocused: Story = {
    args: { focused: true },
    play: async () => {
        await waitFor(() => expect(listeners.size).toBe(SUBSCRIBED));
        unreadList = [mention('new', 'u1')];
        notified();
        await new Promise((resolve) => setTimeout(resolve, 200));
        await expect(notify).not.toHaveBeenCalled();
        // Only the read at the start: none for the frame.
        await expect(notificationsGet).toHaveBeenCalledTimes(1);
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
