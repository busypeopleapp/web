import * as React from 'react';

import type { ChatsApi, WorkspacesApi } from '@busypeople/server/client/api';
import { ChatPins } from '@busypeople/ui/components/chat-pins';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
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
