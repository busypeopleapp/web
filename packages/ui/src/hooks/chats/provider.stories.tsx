import * as React from 'react';

import type {
    IRealtimeConnection,
    IRealtimeFrame,
} from '@busypeople/lib/realtime/client';
import type {
    ChatsApi,
    ChatsChatOutput as Chat,
} from '@busypeople/server/client/api';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import AuthContext, { type User } from '@busypeople/ui/hooks/auth/context';
import authDefault from '@busypeople/ui/hooks/auth/default';
import ChatsProvider from '@busypeople/ui/hooks/chats/provider';
import useChats from '@busypeople/ui/hooks/chats/use';
import RealtimeContext from '@busypeople/ui/hooks/realtime/context';
import realtimeDefault from '@busypeople/ui/hooks/realtime/default';
import WorkspaceSettingsContext from '@busypeople/ui/hooks/workspace-settings/context';
import workspaceSettingsDefault from '@busypeople/ui/hooks/workspace-settings/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';

const ME = 'me';
const chat = (id: string, c: Partial<Chat> = {}): Chat => ({
    created_at: '2026-01-01T00:00:00Z',
    id,
    is_default: false,
    kind: 'channel',
    last_seq: 10,
    members_can_invite: false,
    members_count: 3,
    membership: {
        hidden: false,
        joined_at: '2026-01-01T00:00:00Z',
        last_read_seq: 10,
        muted: false,
        notify: 'all',
        role: 'member',
        user: ME,
    },
    messages_count: 5,
    name: id,
    state: 'open',
    updated_at: '2026-01-01T00:00:00Z',
    visibility: 'public',
    ...c,
});

/**
 * A story's world: a server with two chats and a socket it drives;
 * `off`, chats turned off in the workspace's settings.
 */
function createEnv({ off = false }: { off?: boolean } = {}) {
    let calls = 0;
    const listeners = new Set<(frame: IRealtimeFrame) => void>();
    const connected = new Set<(info: IRealtimeConnection) => void>();
    // The lists asked for from now on, answered by the story.
    const held: ((list: Chat[]) => void)[] = [];
    let hold = false;
    const send = (chatId: string, data: unknown) => {
        for (const listener of listeners) {
            listener({
                chat: chatId,
                data,
                type: 'chat.event',
                workspace: 'w1',
            });
        }
    };
    const api = {
        chatsGet: () => {
            calls++;
            if (hold) {
                return new Promise((resolve) => {
                    held.push((list) => resolve({ data: { list } }));
                });
            }
            return Promise.resolve({
                data: { list: [chat('general'), chat('random')] },
            });
        },
        chatsIdGet: (_: string, id: string) => {
            calls++;
            return Promise.resolve({ data: chat(id) });
        },
        chatsSyncGet: () => {
            calls++;
            return Promise.resolve({
                data: {
                    list: [
                        {
                            chat: 'general',
                            last_read_seq: 8,
                            last_seq: 10,
                            mentions: 0,
                            threads: 0,
                            unread: 2,
                        },
                    ],
                },
            });
        },
    } as unknown as ChatsApi;
    const decorator = (Story: React.ComponentType) => (
        <APIContext.Provider value={{ ...apiDefault, chats: api, ready: true }}>
            <AuthContext.Provider
                value={{
                    ...authDefault,
                    ready: true,
                    user: { id: ME } as User,
                }}
            >
                <WorkspaceContext.Provider
                    value={{
                        ready: true,
                        workspace: { id: 'w1' } as Workspace,
                    }}
                >
                    <RealtimeContext.Provider
                        value={{
                            ...realtimeDefault,
                            onConnected: (listener) => {
                                connected.add(listener);
                                return () => connected.delete(listener);
                            },
                            status: 'open',
                            subscribe: (listener) => {
                                listeners.add(listener);
                                return () => listeners.delete(listener);
                            },
                        }}
                    >
                        <WorkspaceSettingsContext.Provider
                            value={{
                                ...workspaceSettingsDefault,
                                chats: {
                                    ...workspaceSettingsDefault.chats,
                                    enabled: !off,
                                },
                                ready: true,
                            }}
                        >
                            <ChatsProvider workspaceAdmin={false}>
                                <Story />
                            </ChatsProvider>
                        </WorkspaceSettingsContext.Provider>
                    </RealtimeContext.Provider>
                </WorkspaceContext.Provider>
            </AuthContext.Provider>
        </APIContext.Provider>
    );
    const reconnect = () => {
        hold = true;
        for (const listener of connected) {
            listener({ missed: false, reconnected: true });
        }
    };
    return { calls: () => calls, decorator, held, reconnect, send };
}

const Harness = () => {
    const { chats, ready, unread } = useChats();
    return (
        <div>
            <span data-testid="ready">{String(ready)}</span>
            <ul>
                {[...chats.values()].map((c) => (
                    <li key={c.id}>
                        {`${c.name}: ${unread.get(c.id)?.unread ?? 0}`}
                        {c.state !== 'open' && ` (${c.state})`}
                    </li>
                ))}
            </ul>
        </div>
    );
};

const meta: Meta<typeof Harness> = {
    component: Harness,
    title: 'Hooks/useChats',
};

export default meta;
type Story = StoryObj<typeof Harness>;

const loads = createEnv();

export const LoadsChatsAndCounts: Story = {
    decorators: [loads.decorator],
    play: async ({ canvas }) => {
        await expect(await canvas.findByText('general: 2')).toBeInTheDocument();
        await expect(canvas.getByText('random: 0')).toBeInTheDocument();
    },
};

const live = createEnv();

export const FollowsEvents: Story = {
    decorators: [live.decorator],
    play: async ({ canvas }) => {
        await canvas.findByText('general: 2');
        // A message by someone else counts as unread.
        live.send('general', {
            data: { author: 'other', kind: 'text', seq: 11 },
            seq: 11,
            type: 'message.created',
        });
        await expect(await canvas.findByText('general: 3')).toBeInTheDocument();
        // Read on another device, up to the end.
        live.send('general', { data: { seq: 11 }, type: 'member.read' });
        await expect(await canvas.findByText('general: 0')).toBeInTheDocument();
        // A new chat is read through REST.
        live.send('news', { seq: 1, type: 'chat.created' });
        await expect(await canvas.findByText('news: 0')).toBeInTheDocument();
        // A deleted one goes.
        live.send('random', { type: 'chat.deleted' });
        await waitFor(() =>
            expect(canvas.queryByText('random: 0')).not.toBeInTheDocument(),
        );
    },
};

const back = createEnv();

/**
 * Back online: the list is read again, but an answer older than an event
 * that came meanwhile doesn't undo it.
 */
export const KeepsWhatCameWhileReading: Story = {
    decorators: [back.decorator],
    play: async ({ canvas }) => {
        await canvas.findByText('random: 0');
        back.reconnect();
        await waitFor(() => expect(back.held).toHaveLength(1));
        back.send('random', {
            data: { state: 'open' },
            seq: 12,
            type: 'chat.updated',
        });
        // Read before it opened again; the other closed while away.
        back.held[0]!([
            chat('general', { last_seq: 11, state: 'closed' }),
            chat('random', { last_seq: 11, state: 'closed' }),
        ]);
        await expect(
            await canvas.findByText(/^general: \d+ \(closed\)$/),
        ).toBeInTheDocument();
        await expect(canvas.getByText('random: 0')).toBeInTheDocument();
    },
};

const off = createEnv({ off: true });

/** Chats off in the workspace: nothing read nor followed, nothing to wait for. */
export const OffReadsNothing: Story = {
    decorators: [off.decorator],
    play: async ({ canvas }) => {
        await expect(await canvas.findByTestId('ready')).toHaveTextContent(
            'true',
        );
        // An event (none should come) adds nothing either.
        off.send('news', { seq: 1, type: 'chat.created' });
        await new Promise((resolve) => setTimeout(resolve, 50));
        await expect(canvas.queryByRole('listitem')).toBeNull();
        await expect(off.calls()).toBe(0);
    },
};
