import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router';

import ChatPage from '@busypeople/app/pages/workspace/chats/chat';
import PlatformContext, {
    type IPlatform,
} from '@busypeople/app/platform/context';
import type {
    IRealtimeConnection,
    IRealtimeFrame,
} from '@busypeople/lib/realtime/client';
import type { ChatsChatOutput as Chat } from '@busypeople/server/client/api';
import APIContext, { type IAPIValue } from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import AuthContext, {
    type IAuthValue,
} from '@busypeople/ui/hooks/auth/context';
import authDefault from '@busypeople/ui/hooks/auth/default';
import ChatsProvider from '@busypeople/ui/hooks/chats/provider';
import useWorkspaceMemberUpdates from '@busypeople/ui/hooks/members/use-workspace-member-updates';
import RealtimeContext, {
    type IRealtimeValue,
} from '@busypeople/ui/hooks/realtime/context';
import realtimeDefault from '@busypeople/ui/hooks/realtime/default';
import WorkspaceSettingsContext from '@busypeople/ui/hooks/workspace-settings/context';
import workspaceSettingsDefault from '@busypeople/ui/hooks/workspace-settings/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';

const ME = 'me';
const PEER = 'peer';
const CHAT = 'c1';
const REMOVED = /The integration of this bot was removed/;
const LEFT = /The other person left the workspace/;
const SILENT = /This bot isn’t answering right now/;
const ONLY_SENDS = 'This bot only sends messages';

let root: Root;
let container: HTMLElement;
// Members are cached by workspace for the page's life: one per test.
let workspaces = 0;

beforeEach(() => {
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
});
afterEach(() => {
    root.unmount();
    container.remove();
});

/** What the server says of the bot. */
interface IBotState {
    can_message?: boolean;
    direct_chats_read_only?: boolean;
    mentionable?: boolean;
    removed?: boolean;
}

const READY: IBotState = { can_message: true, mentionable: true };
const REMOVED_BOT: IBotState = { removed: true };
/** Added again, not set up yet. */
const NOT_SET_UP: IBotState = {};

/** A direct chat's page, with a bot (as `bot`) or a person (without). */
function show(bot?: IBotState) {
    const workspace = `w${++workspaces}`;
    const server = {
        bot,
        readerRemoved: false,
        /** How many times the other member was read. */
        reads: 0,
        seq: 10,
        state: 'open' as Chat['state'],
    };
    const frames = new Set<(frame: IRealtimeFrame) => void>();
    const connected = new Set<(info: IRealtimeConnection) => void>();
    const answer = (data: unknown) => () => Promise.resolve({ data });
    const theChat = () =>
        ({
            created_at: '2026-01-01T00:00:00Z',
            id: CHAT,
            is_default: false,
            kind: 'direct',
            last_seq: server.seq,
            members_can_invite: false,
            members_count: 2,
            membership: {
                hidden: false,
                joined_at: '2026-01-01T00:00:00Z',
                last_read_seq: 10,
                muted: false,
                notify: 'all',
                role: 'member',
                user: ME,
            },
            messages_count: 0,
            peer: PEER,
            state: server.state,
            updated_at: '2026-01-01T00:00:00Z',
            // Only those with a bot aren't encrypted.
            visibility: bot ? 'closed' : 'private',
        }) as Chat;
    const member = (id: string) => ({
        account: 'active',
        bot:
            id === PEER && server.bot
                ? {
                      can_message: false,
                      direct_chats_read_only: false,
                      handle: 'memo',
                      integration: 'i1',
                      mentionable: false,
                      removed: false,
                      ...server.bot,
                  }
                : null,
        email: '',
        first_name: id === PEER ? 'Memo' : 'Ada',
        kind: id === PEER && bot ? 'bot' : 'person',
        last_name: '',
        removed: id === ME && server.readerRemoved,
        user_id: id,
    });
    const api = {
        ...apiDefault,
        chats: {
            ...apiDefault.chats,
            chatsGet: () => Promise.resolve({ data: { list: [theChat()] } }),
            chatsIdEventsGet: answer({ list: [] }),
            chatsIdMessagesGet: answer({ list: [] }),
            chatsIdReadPost: answer({ last_read_seq: 10 }),
            chatsSyncGet: answer({ list: [] }),
        },
        ready: true,
        workspaces: {
            ...apiDefault.workspaces,
            workspacesMembersBatchGet: (_: string, ids: string[]) => {
                if (ids.includes(PEER)) server.reads++;
                return Promise.resolve({ data: { list: ids.map(member) } });
            },
        },
    } as unknown as IAPIValue;
    const realtime: IRealtimeValue = {
        ...realtimeDefault,
        onConnected: (listener) => {
            connected.add(listener);
            return () => connected.delete(listener);
        },
        status: 'open',
        subscribe: (listener) => {
            frames.add(listener);
            return () => frames.delete(listener);
        },
    };
    const Members = () => {
        useWorkspaceMemberUpdates();
        return null;
    };
    root.render(
        <MemoryRouter initialEntries={[`/chats/${CHAT}`]}>
            <PlatformContext.Provider value={{ kind: 'web' } as IPlatform}>
                <APIContext.Provider value={api}>
                    <AuthContext.Provider
                        value={
                            {
                                ...authDefault,
                                ready: true,
                                user: { id: ME },
                            } as IAuthValue
                        }
                    >
                        <WorkspaceContext.Provider
                            value={{
                                ready: true,
                                workspace: { id: workspace } as Workspace,
                            }}
                        >
                            <WorkspaceSettingsContext.Provider
                                value={{
                                    ...workspaceSettingsDefault,
                                    chats: {
                                        ...workspaceSettingsDefault.chats,
                                        enabled: true,
                                    },
                                    ready: true,
                                }}
                            >
                                <RealtimeContext.Provider value={realtime}>
                                    <Members />
                                    <ChatsProvider workspaceAdmin={false}>
                                        <Routes>
                                            <Route
                                                element={<ChatPage />}
                                                path="/chats/:chatId"
                                            />
                                        </Routes>
                                    </ChatsProvider>
                                </RealtimeContext.Provider>
                            </WorkspaceSettingsContext.Provider>
                        </WorkspaceContext.Provider>
                    </AuthContext.Provider>
                </APIContext.Provider>
            </PlatformContext.Provider>
        </MemoryRouter>,
    );
    const send = (frame: Partial<IRealtimeFrame>) => {
        for (const listener of frames) {
            listener({ workspace, ...frame } as IRealtimeFrame);
        }
    };
    return {
        /** The chat's state changes on the server, told live or not. */
        chat: (state: Chat['state'], live = true) => {
            server.state = state;
            server.seq++;
            if (!live) return;
            send({
                chat: CHAT,
                data: {
                    data: { state },
                    seq: server.seq,
                    type: 'chat.updated',
                },
                type: 'chat.event',
            });
        },
        /** The bot's frame. */
        frame: () =>
            send({
                data: {
                    bot: true,
                    first_name: 'Memo',
                    position: null,
                    user: PEER,
                },
                type: 'workspace.member.updated',
            }),
        /** Waits until the bot was read: what comes next is a change. */
        known: () =>
            expect
                .poll(() => server.reads, { timeout: 5_000 })
                .toBeGreaterThan(0),
        reconnect: (missed: boolean) => {
            for (const listener of connected) {
                listener({ missed, reconnected: true });
            }
        },
        server,
    };
}

const composer = () => page.getByRole('textbox');
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('A direct chat whose integration is removed, then added again', () => {
    it('follows it live, the chat reopened before the bot’s frame', async () => {
        const app = show(READY);
        await app.known();
        await expect.element(composer()).toBeEnabled();

        // Removed: no frame says it of the bot.
        app.server.bot = REMOVED_BOT;
        app.chat('closed');
        await expect.element(page.getByText(REMOVED)).toBeVisible();
        expect(page.getByText(LEFT).query()).toBeNull();
        expect(composer().query()).toBeNull();
        await wait(1_500);
        await expect.element(page.getByText(REMOVED)).toBeVisible();

        // Added again: the chat first. Never a box that can be used.
        app.server.bot = NOT_SET_UP;
        app.chat('open');
        await expect.element(page.getByText(SILENT)).toBeVisible();
        expect(page.getByText(REMOVED).query()).toBeNull();
        await expect.element(composer()).toBeDisabled();
        app.frame();
        await wait(1_500);
        await expect.element(page.getByText(SILENT)).toBeVisible();

        // Set up.
        app.server.bot = READY;
        app.frame();
        await expect.element(composer()).toBeEnabled();
        expect(page.getByText(SILENT).query()).toBeNull();
    });

    it('follows it live, the bot’s frame before the chat reopens', async () => {
        const app = show(READY);
        await app.known();
        await expect.element(composer()).toBeEnabled();
        app.server.bot = REMOVED_BOT;
        app.chat('closed');
        await expect.element(page.getByText(REMOVED)).toBeVisible();

        app.server.bot = NOT_SET_UP;
        app.frame();
        await wait(1_500);
        // Known as back, but its chat is still closed.
        await expect.element(page.getByText(REMOVED)).toBeVisible();
        app.chat('open');
        await expect.element(page.getByText(SILENT)).toBeVisible();
        await expect.element(composer()).toBeDisabled();
    });

    it('brings back the notice of a bot that only sends messages', async () => {
        const app = show({ direct_chats_read_only: true });
        await app.known();
        await expect.element(page.getByText(ONLY_SENDS)).toBeVisible();
        app.server.bot = { direct_chats_read_only: true, removed: true };
        app.chat('closed');
        await expect.element(page.getByText(REMOVED)).toBeVisible();
        expect(page.getByText(ONLY_SENDS).query()).toBeNull();
        await wait(1_500);

        app.server.bot = { direct_chats_read_only: true };
        app.chat('open');
        await expect.element(page.getByText(ONLY_SENDS)).toBeVisible();
        expect(page.getByText(SILENT).query()).toBeNull();
        expect(composer().query()).toBeNull();
    });

    it.each([true, false])(
        'catches up after a lost connection (missed changes: %s)',
        async (missed) => {
            const app = show(READY);
            await app.known();
            await expect.element(composer()).toBeEnabled();
            app.server.bot = REMOVED_BOT;
            app.chat('closed', false);
            app.reconnect(missed);
            await expect.element(page.getByText(REMOVED)).toBeVisible();

            app.server.bot = NOT_SET_UP;
            app.chat('open', false);
            app.reconnect(missed);
            await expect.element(page.getByText(SILENT)).toBeVisible();
            await expect.element(composer()).toBeDisabled();
        },
    );

    it('doesn’t blame the integration when the reader left', async () => {
        const app = show(READY);
        await app.known();
        await expect.element(composer()).toBeEnabled();
        app.server.readerRemoved = true;
        app.chat('closed');
        await expect
            .element(page.getByText(/This chat is closed/))
            .toBeVisible();
        expect(page.getByText(REMOVED).query()).toBeNull();
    });
});

describe('A direct chat with a person who leaves, then comes back', () => {
    it('says they left, then nothing', async () => {
        const app = show();
        await expect
            .poll(() => document.querySelector('[data-slot="chat-main"]'))
            .not.toBeNull();
        expect(page.getByText(LEFT).query()).toBeNull();
        app.chat('closed');
        await expect.element(page.getByText(LEFT)).toBeVisible();
        expect(page.getByText(REMOVED).query()).toBeNull();
        app.chat('open');
        await expect.element(page.getByText(LEFT)).not.toBeInTheDocument();
    });
});
