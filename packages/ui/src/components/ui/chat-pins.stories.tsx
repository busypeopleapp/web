import * as React from 'react';

import type { IRealtimeFrame } from '@busypeople/lib/realtime/client';
import type { ChatsApi, WorkspacesApi } from '@busypeople/server/client/api';
import { ChatPins } from '@busypeople/ui/components/chat-pins';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import RealtimeContext from '@busypeople/ui/hooks/realtime/context';
import realtimeDefault from '@busypeople/ui/hooks/realtime/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

const pinned = (id: string, body: string) => ({
    message: {
        body,
        chat: 'c',
        created_at: '2026-06-01T12:00:00Z',
        id,
        kind: 'text',
        seq: 1,
    },
    pinned_at: '2026-06-01T13:00:00Z',
    pinned_by: 'ann',
});

const unpinned: string[] = [];

const withPins = (Story: React.ComponentType) => (
    <APIContext.Provider
        value={{
            ...apiDefault,
            chats: {
                chatsIdMessagesMessageIdPinDelete: (
                    _w: string,
                    _c: string,
                    id: string,
                ) => {
                    unpinned.push(id);
                    return Promise.resolve({});
                },
                chatsIdPinsGet: () =>
                    Promise.resolve({
                        data: {
                            list: [
                                pinned('m2', 'The **release** plan'),
                                pinned('m1', 'The meeting notes'),
                            ],
                        },
                    }),
            } as unknown as ChatsApi,
            workspaces: {
                workspacesMembersBatchGet: () =>
                    Promise.resolve({ data: { list: [] } }),
            } as unknown as WorkspacesApi,
        }}
    >
        <WorkspaceContext.Provider
            value={{ ready: true, workspace: { id: 'w' } as Workspace }}
        >
            <Story />
        </WorkspaceContext.Provider>
    </APIContext.Provider>
);

const meta: Meta<typeof ChatPins> = {
    args: {
        canUnpin: true,
        chatId: 'c',
        onOpen: fn(),
        onOpenChange: fn(),
        open: true,
    },
    component: ChatPins,
    decorators: [withPins],
    title: 'UI/ChatPins',
};

export default meta;
type Story = StoryObj<typeof ChatPins>;

/** The pinned messages, latest first: each opens, or is unpinned. */
export const Pins: Story = {
    play: async ({ args, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const dialog = await body.findByRole('dialog');
        const pins = await within(dialog).findAllByText(
            /The (release|meeting)/,
        );
        await expect(pins.map((p) => p.textContent)).toEqual([
            'The release plan',
            'The meeting notes',
        ]);
        await userEvent.click(
            within(dialog).getAllByRole('button', { name: 'Unpin' })[1],
        );
        await waitFor(() =>
            expect(within(dialog).queryByText('The meeting notes')).toBeNull(),
        );
        await expect(unpinned).toEqual(['m1']);
        await userEvent.click(
            within(dialog).getByRole('button', { name: 'Open' }),
        );
        await expect(args.onOpen).toHaveBeenCalledWith('m2');
        await expect(args.onOpenChange).toHaveBeenCalledWith(false);
    },
};

/** A read-only workspace: the pins are listed and open, none is unpinned. */
export const ReadOnlyWorkspace: Story = {
    decorators: [
        (Story) => (
            <WorkspaceContext.Provider
                value={{
                    ready: true,
                    state: 'read_only',
                    workspace: { id: 'w' } as Workspace,
                }}
            >
                <Story />
            </WorkspaceContext.Provider>
        ),
    ],
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const dialog = await body.findByRole('dialog');
        await expect(
            await within(dialog).findByText('The release plan'),
        ).toBeVisible();
        await expect(
            within(dialog).queryByRole('button', { name: 'Unpin' }),
        ).toBeNull();
        await expect(
            within(dialog).getAllByRole('button', { name: 'Open' }).length,
        ).toBeGreaterThan(0);
    },
};

const BOT = '0190a0e0-0000-7000-8000-0000000000b1';
const BOT_WORKSPACE = 'chat-pins-bot-stories';

const botPin = (used: boolean) => {
    const pin = pinned('m3', 'The request');
    return {
        ...pin,
        message: {
            ...pin.message,
            author: BOT,
            payload: {
                actions: [
                    {
                        name: { en_US: 'Approve' },
                        once: true,
                        target: { key: 'approve', type: 'callback' },
                        used: used
                            ? { at: '2026-06-01T14:00:00Z', by: BOT }
                            : undefined,
                    },
                    {
                        name: { en_US: 'My reminders' },
                        target: { type: 'reminders' },
                    },
                ],
                // Over: the bot dims it.
                dimmed: used || undefined,
            },
        },
    };
};

const listeners = new Set<(frame: IRealtimeFrame) => void>();

/** A bot's pinned message: its buttons work, and follow its changes. */
export const BotButtons: Story = {
    args: { canAct: true },
    decorators: [
        (Story) => (
            <APIContext.Provider
                value={{
                    ...apiDefault,
                    chats: {
                        chatsIdPinsGet: () =>
                            Promise.resolve({
                                data: { list: [botPin(false)] },
                            }),
                    } as unknown as ChatsApi,
                    workspaces: {
                        workspacesMembersBatchGet: () =>
                            Promise.resolve({
                                data: {
                                    list: [
                                        {
                                            bot: {
                                                handle: 'memo',
                                                integration: 'i',
                                            },
                                            first_name: 'Memo',
                                            kind: 'bot',
                                            user_id: BOT,
                                        },
                                    ],
                                },
                            }),
                    } as unknown as WorkspacesApi,
                }}
            >
                <WorkspaceContext.Provider
                    value={{
                        ready: true,
                        workspace: { id: BOT_WORKSPACE } as Workspace,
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
                        <Story />
                    </RealtimeContext.Provider>
                </WorkspaceContext.Provider>
            </APIContext.Provider>
        ),
    ],
    play: async ({ args, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const dialog = within(await body.findByRole('dialog'));
        await expect(
            await dialog.findByRole(
                'button',
                { name: 'Approve' },
                { timeout: 3000 },
            ),
        ).not.toHaveAttribute('aria-disabled');
        const pin = dialog
            .getByText('The request')
            .closest('[data-slot="chat-pin"]');
        await expect(pin).not.toHaveAttribute('data-dimmed');
        for (const listener of listeners) {
            listener({
                chat: 'c',
                data: { data: botPin(true).message, type: 'message.updated' },
                type: 'chat.event',
                workspace: BOT_WORKSPACE,
            } as IRealtimeFrame);
        }
        await dialog.findByText(/“Approve” used by Memo/);
        await expect(
            dialog.getByRole('button', { name: 'Approve' }),
        ).toHaveAttribute('aria-disabled', 'true');
        await waitFor(() => expect(pin).toHaveAttribute('data-dimmed'));
        // Leading elsewhere, it closes the panel.
        const link = dialog.getByRole('link', { name: 'My reminders' });
        link.addEventListener('click', (e) => e.preventDefault());
        await userEvent.click(link);
        await expect(args.onOpenChange).toHaveBeenCalledWith(false);
    },
};
