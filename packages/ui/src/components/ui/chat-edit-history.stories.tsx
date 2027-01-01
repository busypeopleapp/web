import * as React from 'react';

import type { ChatsApi, WorkspacesApi } from '@busypeople/server/client/api';
import { ChatEditHistory } from '@busypeople/ui/components/chat-edit-history';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor, within } from 'storybook/test';

const BOT = '0190a0e0-0000-7000-8000-0000000000b1';

const buttons = (name: string) => ({
    actions: [
        { name: { en_US: name }, target: { key: 'k', type: 'callback' } },
    ],
});

const withHistory = (Story: React.ComponentType) => (
    <APIContext.Provider
        value={{
            ...apiDefault,
            chats: {
                chatsIdMessagesMessageIdEditsGet: () =>
                    Promise.resolve({
                        data: {
                            edits: [
                                {
                                    body: 'First version',
                                    edited_at: '2026-06-01T12:00:00Z',
                                    payload: buttons('Approve'),
                                    version: 1,
                                },
                                {
                                    body: 'Second version',
                                    edited_at: '2026-06-01T12:05:00Z',
                                    payload: { dimmed: true },
                                    version: 2,
                                },
                            ],
                            message: { author: BOT, id: 'm' },
                        },
                    }),
            } as unknown as ChatsApi,
            workspaces: {
                workspacesMembersBatchGet: () =>
                    Promise.resolve({
                        data: {
                            list: [
                                {
                                    bot: { handle: 'memo', integration: 'i' },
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
                workspace: { id: 'chat-edit-history-stories' } as Workspace,
            }}
        >
            <Story />
        </WorkspaceContext.Provider>
    </APIContext.Provider>
);

const meta: Meta<typeof ChatEditHistory> = {
    args: { chatId: 'c', messageId: 'm', onClose: fn() },
    component: ChatEditHistory,
    decorators: [withHistory],
    title: 'UI/ChatEditHistory',
};

export default meta;
type Story = StoryObj<typeof ChatEditHistory>;

/** The versions, latest first. */
export const Versions: Story = {
    play: async ({ args, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const dialog = await body.findByRole('dialog');
        const second = await within(dialog).findByText('Second version');
        const first = within(dialog).getByText('First version');
        await expect(
            second.compareDocumentPosition(first) &
                Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy();
        // Its buttons then, to see only.
        await expect(
            await within(dialog).findByRole(
                'button',
                { name: 'Approve' },
                { timeout: 3000 },
            ),
        ).toBeDisabled();
        // Each dimmed, or not, as it was.
        await waitFor(() =>
            expect(second.closest('li')).toHaveAttribute('data-dimmed'),
        );
        await expect(first.closest('li')).not.toHaveAttribute('data-dimmed');
        await within(dialog).getByRole('button', { name: 'Close' }).click();
        await expect(args.onClose).toHaveBeenCalled();
    },
};
