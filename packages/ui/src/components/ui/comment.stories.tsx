import * as React from 'react';

import type {
    WorkspacesApi,
    WorkspacesWorkspaceMemberOutput,
} from '@busypeople/server/client/api';
import {
    CommentComposer,
    CommentItem,
} from '@busypeople/ui/components/comment';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import WorkspaceSettingsContext from '@busypeople/ui/hooks/workspace-settings/context';
import settingsDefault from '@busypeople/ui/hooks/workspace-settings/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';
import { cn } from '@busypeople/ui/lib/utils';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { Toaster } from 'sonner';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

// A workspace of its own: the member cache is shared between stories.
const WORKSPACE = 'comment-stories';
const ANN = '0190a0e0-0000-7000-8000-0000000000a1';
const WAIT = { timeout: 3000 };

const people: Record<string, Partial<WorkspacesWorkspaceMemberOutput>> = {
    [ANN]: { first_name: 'Ann', last_name: 'Lee' },
};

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
                                is_admin: false,
                                since: '2026-01-01T00:00:00Z',
                                user_id: id,
                                ...people[id],
                            })),
                        },
                    }),
            } as unknown as WorkspacesApi,
        }}
    >
        <WorkspaceContext.Provider
            value={{
                ready: true,
                workspace: { id: WORKSPACE } as Workspace,
            }}
        >
            {/* AI content shown: the app marks. */}
            <WorkspaceSettingsContext.Provider
                value={{ ...settingsDefault, ready: true, showAIContent: true }}
            >
                <ul className={cn('w-96')}>
                    <Story />
                </ul>
            </WorkspaceSettingsContext.Provider>
        </WorkspaceContext.Provider>
    </APIContext.Provider>
);

const doc = (text: string) => ({
    content: [{ content: [{ text, type: 'text' }], type: 'paragraph' }],
    type: 'doc',
});

const meta: Meta<typeof CommentItem> = {
    args: {
        canDelete: false,
        canEdit: false,
        comment: {
            author: ANN,
            content: doc('Looks good to me'),
            created_at: '2026-06-01T12:00:00Z',
            deleted_at: null,
            edited_at: null,
        },
        onDelete: fn(() => Promise.resolve()),
        onEdit: fn(() => Promise.resolve()),
    },
    component: CommentItem,
    decorators: [withMembers],
    title: 'UI/Comment',
};

export default meta;
type Story = StoryObj<typeof CommentItem>;

/** Someone else's comment: who, and what, without actions. */
export const Default: Story = {
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByText('Ann Lee', {}, WAIT),
        ).toBeVisible();
        await expect(canvas.getByText('Looks good to me')).toBeVisible();
        await expect(
            canvas.queryByRole('button', { name: 'Edit the comment' }),
        ).toBeNull();
        await expect(
            canvas.queryByRole('button', { name: 'Delete the comment' }),
        ).toBeNull();
    },
};

/** Edited: said beside the time. */
export const Edited: Story = {
    args: {
        comment: {
            author: ANN,
            content: doc('Looks good to me'),
            created_at: '2026-06-01T12:00:00Z',
            deleted_at: null,
            edited_at: '2026-06-01T12:05:00Z',
        },
    },
    play: async ({ canvas }) => {
        await expect(await canvas.findByText(/· edited/)).toBeVisible();
    },
};

/** Deleted: a placeholder, no actions, not "edited". */
export const Deleted: Story = {
    args: {
        canDelete: true,
        canEdit: true,
        comment: {
            author: ANN,
            content: null,
            created_at: '2026-06-01T12:00:00Z',
            deleted_at: '2026-06-01T13:00:00Z',
            edited_at: '2026-06-01T12:05:00Z',
        },
    },
    play: async ({ canvas }) => {
        await expect(canvas.getByText('Comment deleted')).toBeVisible();
        await expect(canvas.queryByText(/edited/)).toBeNull();
        await expect(canvas.queryByRole('button')).toBeNull();
    },
};

/**
 * A former member's (their data erased): deleted, by "Former member", and
 * faded.
 */
export const FormerMember: Story = {
    args: {
        comment: {
            author: null,
            content: null,
            created_at: '2026-06-01T12:00:00Z',
            deleted_at: '2026-06-01T13:00:00Z',
            edited_at: null,
        },
    },
    play: async ({ canvas, canvasElement }) => {
        await expect(canvas.getByText('Comment deleted')).toBeVisible();
        await expect(canvas.getByText('Former member')).toBeVisible();
        await expect(
            canvasElement.querySelector('[data-slot="comment"]'),
        ).toHaveClass('opacity-70');
    },
};

/** A moderator on someone else's comment: delete only, once confirmed. */
export const Moderator: Story = {
    args: { canDelete: true },
    play: async ({ args, canvas, canvasElement }) => {
        await expect(
            canvas.queryByRole('button', { name: 'Edit the comment' }),
        ).toBeNull();
        await userEvent.click(
            canvas.getByRole('button', { name: 'Delete the comment' }),
        );
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.click(
            await body.findByRole('button', { name: 'Confirm' }),
        );
        await waitFor(() => expect(args.onDelete).toHaveBeenCalledOnce());
    },
};

/** A refused deletion says so. */
export const DeleteRefused: Story = {
    args: {
        canDelete: true,
        onDelete: fn(() => Promise.reject(new Error('refused'))),
    },
    decorators: [
        (Story: React.ComponentType) => (
            <>
                <Story />
                <Toaster />
            </>
        ),
    ],
    play: async ({ canvas, canvasElement }) => {
        await userEvent.click(
            canvas.getByRole('button', { name: 'Delete the comment' }),
        );
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.click(
            await body.findByRole('button', { name: 'Confirm' }),
        );
        await expect(
            await body.findByText('The comment could not be deleted.'),
        ).toBeInTheDocument();
    },
};

/** The author edits it: the body in the composer, saved with ⌘/Ctrl+Enter. */
export const Edit: Story = {
    args: { canDelete: true, canEdit: true },
    play: async ({ args, canvas }) => {
        await userEvent.click(
            canvas.getByRole('button', { name: 'Edit the comment' }),
        );
        const editor = await canvas.findByRole('textbox');
        await waitFor(() => expect(editor).toHaveFocus());
        await userEvent.type(editor, ' too');
        await userEvent.keyboard('{Control>}{Enter}{/Control}');
        await waitFor(() =>
            expect(args.onEdit).toHaveBeenCalledWith(
                expect.objectContaining({ type: 'doc' }),
            ),
        );
        await waitFor(() =>
            expect(
                canvas.getByRole('button', { name: 'Edit the comment' }),
            ).toBeVisible(),
        );
    },
};

/** Escape gives the edit up: nothing saved. */
export const EditCancelled: Story = {
    args: { canEdit: true },
    play: async ({ args, canvas }) => {
        await userEvent.click(
            canvas.getByRole('button', { name: 'Edit the comment' }),
        );
        const editor = await canvas.findByRole('textbox');
        await waitFor(() => expect(editor).toHaveFocus());
        await userEvent.keyboard('{Escape}');
        await expect(await canvas.findByText('Looks good to me')).toBeVisible();
        await expect(args.onEdit).not.toHaveBeenCalled();
    },
};

/** Sent by the composer: refused, to show how it says so. */
const send = fn(() => Promise.reject(new Error('refused')));

/** An empty comment is not sent; a refused one says so on the form. */
export const Composer: Story = {
    play: async ({ canvas }) => {
        send.mockClear();
        await userEvent.click(canvas.getByRole('button', { name: 'Reply' }));
        await expect(send).not.toHaveBeenCalled();
        await userEvent.type(canvas.getByRole('textbox'), 'On it');
        await userEvent.click(canvas.getByRole('button', { name: 'Reply' }));
        await waitFor(() => expect(send).toHaveBeenCalledOnce());
        await expect(
            await canvas.findByText('The comment could not be sent.'),
        ).toBeVisible();
    },
    render: () => (
        <CommentComposer
            placeholder="Reply…"
            submitLabel="Reply"
            onSubmit={send}
        />
    ),
};

/** Reactions: the user's own toggled off, another added from the button. */
export const WithReactions: Story = {
    args: {
        canReact: true,
        comment: {
            author: ANN,
            content: doc('Looks good to me'),
            created_at: '2026-06-01T12:00:00Z',
            deleted_at: null,
            edited_at: null,
            reactions: [{ emoji: '👍', users: [ANN, 'me'] }],
        },
        me: 'me',
        onReact: fn(),
    },
    play: async ({ args, canvas }) => {
        const mine = await canvas.findByRole(
            'button',
            { name: 'Ann Lee and you reacted with 👍' },
            WAIT,
        );
        await expect(mine).toHaveAttribute('aria-pressed', 'true');
        await userEvent.click(mine);
        await expect(args.onReact).toHaveBeenCalledWith('👍', false);
        await expect(
            canvas.getAllByRole('button', { name: 'Add a reaction' }),
        ).toHaveLength(2);
    },
};

/** Written with an app: its mark beside the time. */
export const ViaApp: Story = {
    args: {
        comment: {
            author: ANN,
            content: doc('Looks good to me'),
            created_at: '2026-06-01T12:00:00Z',
            deleted_at: null,
            edited_at: null,
            via_app: { id: null, logo_uri: null, name: 'Claude' },
        },
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('img', { name: 'Written with Claude' }),
        ).toBeVisible();
    },
};

/** In a read-only workspace. */
const readOnly = (Story: React.ComponentType) => (
    <WorkspaceContext.Provider
        value={{
            ready: true,
            state: 'read_only',
            workspace: { id: WORKSPACE } as Workspace,
        }}
    >
        <Story />
    </WorkspaceContext.Provider>
);

/**
 * A read-only workspace: the comment and its reactions show; no edit,
 * delete nor reaction, even for its author.
 */
export const ReadOnlyWorkspace: Story = {
    args: {
        canDelete: true,
        canEdit: true,
        canReact: true,
        comment: {
            author: ANN,
            content: doc('Looks good to me'),
            created_at: '2026-06-01T12:00:00Z',
            deleted_at: null,
            edited_at: null,
            reactions: [{ emoji: '👍', users: [ANN, 'me'] }],
        },
        me: 'me',
        onReact: fn(),
    },
    decorators: [readOnly],
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByRole(
                'button',
                { name: 'Ann Lee and you reacted with 👍' },
                WAIT,
            ),
        ).toBeDisabled();
        await expect(canvas.getByText('Looks good to me')).toBeVisible();
        for (const name of [
            'Add a reaction',
            'Edit the comment',
            'Delete the comment',
        ]) {
            await expect(canvas.queryByRole('button', { name })).toBeNull();
        }
    },
};

/** A read-only workspace: the note in place of the comment box. */
export const ReadOnlyComposer: Story = {
    decorators: [readOnly],
    play: async ({ canvas }) => {
        await expect(
            canvas.getByText('This workspace is read-only.'),
        ).toBeVisible();
        await expect(canvas.queryByRole('textbox')).toBeNull();
        await expect(
            canvas.queryByRole('button', { name: 'Reply' }),
        ).toBeNull();
    },
    render: () => (
        <CommentComposer
            placeholder="Reply…"
            submitLabel="Reply"
            onSubmit={send}
        />
    ),
};
