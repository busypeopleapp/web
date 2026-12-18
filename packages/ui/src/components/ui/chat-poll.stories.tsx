import * as React from 'react';

import type {
    ChatsMessageOutput as Message,
    WorkspacesApi,
} from '@busypeople/server/client/api';
import { ChatPoll } from '@busypeople/ui/components/chat-poll';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

const ANN = '0190a0e0-0000-7000-8000-0000000000a1';

const withMembers = (Story: React.ComponentType) => (
    <APIContext.Provider
        value={{
            ...apiDefault,
            workspaces: {
                workspacesMembersBatchGet: (_w: string, ids: string[] = []) =>
                    Promise.resolve({
                        data: {
                            list: ids.map((id) => ({
                                email: `${id}@example.com`,
                                first_name: 'Ann',
                                is_admin: false,
                                last_name: 'Lee',
                                since: '2026-01-01T00:00:00Z',
                                user_id: id,
                            })),
                        },
                    }),
            } as unknown as WorkspacesApi,
        }}
    >
        <WorkspaceContext.Provider
            value={{ ready: true, workspace: { id: 'chat-poll' } as Workspace }}
        >
            <Story />
        </WorkspaceContext.Provider>
    </APIContext.Provider>
);

const poll = (p: Partial<NonNullable<Message['poll']>> = {}): Message => ({
    author: ANN,
    body: 'Lunch?',
    chat: 'c',
    created_at: '2026-06-01T12:00:00Z',
    id: 'p',
    kind: 'poll',
    poll: {
        anonymous: false,
        closed: false,
        multiple: false,
        my_votes: [],
        open_options: false,
        options: [
            { text: 'Pizza', voters: [ANN], votes: 1 },
            { text: 'Sushi', voters: [], votes: 0 },
        ],
        ...p,
    },
    seq: 1,
    via_app: null,
});

const meta: Meta<typeof ChatPoll> = {
    args: {
        canClose: false,
        canVote: true,
        message: poll(),
        onClose: fn(() => Promise.resolve()),
        onVote: fn(() => Promise.resolve()),
    },
    component: ChatPoll,
    decorators: [withMembers],
    title: 'UI/ChatPoll',
};

export default meta;
type Story = StoryObj<typeof ChatPoll>;

/** One choice: a click votes. Voters show by name. */
export const OneChoice: Story = {
    play: async ({ args, canvas }) => {
        await expect(canvas.getByText('One choice · 1 vote')).toBeVisible();
        await waitFor(() => expect(canvas.getByText('Ann Lee')).toBeVisible(), {
            timeout: 3000,
        });
        await userEvent.click(canvas.getByRole('button', { name: /Sushi/ }));
        await expect(args.onVote).toHaveBeenCalledWith([1]);
    },
};

/** Several choices: ticked, then sent; votes can be taken back. */
export const SeveralChoices: Story = {
    args: { message: poll({ multiple: true, my_votes: [0] }) },
    play: async ({ args, canvas }) => {
        await expect(
            canvas.getByRole('button', { name: /Pizza/ }),
        ).toHaveAttribute('aria-pressed', 'true');
        await userEvent.click(canvas.getByRole('button', { name: /Sushi/ }));
        await userEvent.click(
            canvas.getByRole('button', { name: 'Change my vote' }),
        );
        await expect(args.onVote).toHaveBeenCalledWith([0, 1]);
        await userEvent.click(
            canvas.getByRole('button', { name: 'Take back my vote' }),
        );
        await expect(args.onVote).toHaveBeenCalledWith([]);
    },
};

/** Closed: the results only. */
export const Closed: Story = {
    args: {
        canClose: true,
        message: poll({ closed: true, closed_at: '2026-06-02T12:00:00Z' }),
    },
    play: async ({ canvas }) => {
        await expect(canvas.getByText(/Closed/)).toBeVisible();
        await expect(
            canvas.getByRole('button', { name: /Pizza/ }),
        ).toBeDisabled();
        await expect(
            canvas.queryByRole('button', { name: 'Close the poll' }),
        ).toBeNull();
    },
};

/** Its author closes it early, after confirming; a refusal says so. */
export const CloseEarly: Story = {
    args: {
        canClose: true,
        message: poll({ anonymous: true }),
        onClose: fn(() => Promise.reject(new Error('refused'))),
    },
    play: async ({ args, canvas, canvasElement }) => {
        // Anonymous: no names.
        await expect(canvas.queryByText('Ann Lee')).toBeNull();
        await userEvent.click(
            canvas.getByRole('button', { name: 'Close the poll' }),
        );
        const dialog = await within(
            canvasElement.ownerDocument.body,
        ).findByRole('alertdialog');
        await userEvent.click(
            within(dialog).getByRole('button', { name: 'Confirm' }),
        );
        await expect(args.onClose).toHaveBeenCalled();
        await expect(await canvas.findByRole('alert')).toHaveTextContent(
            'The poll could not be closed.',
        );
    },
};

/** Open to new options: a new one is added, an existing one refused. */
export const AddOption: Story = {
    args: {
        canAddOption: true,
        message: poll({ open_options: true }),
        onAddOption: fn(() => Promise.resolve()),
    },
    play: async ({ args, canvas }) => {
        await expect(canvas.getByText(/Open to new options/)).toBeVisible();
        const field = canvas.getByRole('textbox', { name: 'Another option' });
        await userEvent.type(field, ' pizza ');
        await userEvent.click(canvas.getByRole('button', { name: 'Add' }));
        await expect(
            await canvas.findByText('This option is already there.'),
        ).toBeVisible();
        await expect(args.onAddOption).not.toHaveBeenCalled();
        await userEvent.clear(field);
        await userEvent.type(field, 'Tacos{Enter}');
        await expect(args.onAddOption).toHaveBeenCalledWith('Tacos');
        await waitFor(() => expect(field).toHaveValue(''));
    },
};

/**
 * A read-only workspace: the results show; no vote, new option nor
 * closing, whatever the permissions.
 */
export const ReadOnlyWorkspace: Story = {
    args: {
        canAddOption: true,
        canClose: true,
        message: poll({ open_options: true }),
        onAddOption: fn(() => Promise.resolve()),
    },
    decorators: [
        (Story) => (
            <WorkspaceContext.Provider
                value={{
                    ready: true,
                    state: 'read_only',
                    workspace: { id: 'chat-poll' } as Workspace,
                }}
            >
                <Story />
            </WorkspaceContext.Provider>
        ),
    ],
    play: async ({ args, canvas }) => {
        await expect(
            canvas.getByText('One choice · Open to new options · 1 vote'),
        ).toBeVisible();
        const sushi = canvas.getByRole('button', { name: /Sushi/ });
        await expect(sushi).toBeDisabled();
        await userEvent.click(sushi, { pointerEventsCheck: 0 });
        await expect(args.onVote).not.toHaveBeenCalled();
        await expect(
            canvas.queryByRole('textbox', { name: 'Another option' }),
        ).toBeNull();
        await expect(
            canvas.queryByRole('button', { name: /Close/ }),
        ).toBeNull();
    },
};
