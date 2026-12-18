import * as React from 'react';

import type { ChatsApi, WorkspacesApi } from '@busypeople/server/client/api';
import { ChatEditHistory } from '@busypeople/ui/components/chat-edit-history';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, within } from 'storybook/test';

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
                                    version: 1,
                                },
                                {
                                    body: 'Second version',
                                    edited_at: '2026-06-01T12:05:00Z',
                                    version: 2,
                                },
                            ],
                            message: { id: 'm' },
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
        await within(dialog).getByRole('button', { name: 'Close' }).click();
        await expect(args.onClose).toHaveBeenCalled();
    },
};
