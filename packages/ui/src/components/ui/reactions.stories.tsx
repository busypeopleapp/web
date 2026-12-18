import * as React from 'react';

import type { IEmoji } from '@busypeople/lib/emoji/catalog';
import type {
    WorkspacesApi,
    WorkspacesWorkspaceMemberOutput,
} from '@busypeople/server/client/api';
import { Reactions } from '@busypeople/ui/components/reactions';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import EmojiContext from '@busypeople/ui/hooks/emoji/context';
import emojiDefault from '@busypeople/ui/hooks/emoji/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';

// A workspace of its own: the member cache is shared between stories.
const WORKSPACE = 'reactions-stories';
const ME = '0190a0e0-0000-7000-8000-0000000000e2';
const ANN = '0190a0e0-0000-7000-8000-0000000000a2';
const WAIT = { timeout: 3000 };

const people: Record<string, Partial<WorkspacesWorkspaceMemberOutput>> = {
    [ANN]: { first_name: 'Ann', last_name: 'Lee' },
    [ME]: { first_name: 'Me', last_name: 'Myself' },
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
            <Story />
        </WorkspaceContext.Provider>
    </APIContext.Provider>
);

const meta: Meta<typeof Reactions> = {
    args: {
        canReact: true,
        me: ME,
        onToggle: fn(),
        reactions: [
            { emoji: '👍', users: [ANN, ME] },
            { emoji: '🎉', users: [ANN] },
        ],
    },
    component: Reactions,
    decorators: [withMembers],
    title: 'UI/Reactions',
};

export default meta;
type Story = StoryObj<typeof Reactions>;

/** A chip per emoji: the user's own pressed; a click takes it back. */
export const Default: Story = {
    play: async ({ args, canvas }) => {
        const mine = await canvas.findByRole(
            'button',
            { name: 'Ann Lee and you reacted with 👍' },
            WAIT,
        );
        await expect(mine).toHaveAttribute('aria-pressed', 'true');
        await userEvent.click(mine);
        await expect(args.onToggle).toHaveBeenCalledWith('👍', false);

        const theirs = canvas.getByRole('button', {
            name: 'Ann Lee reacted with 🎉',
        });
        await expect(theirs).toHaveAttribute('aria-pressed', 'false');
        await userEvent.click(theirs);
        await expect(args.onToggle).toHaveBeenCalledWith('🎉', true);
        await expect(
            canvas.getByRole('button', { name: 'Add a reaction' }),
        ).toBeVisible();
    },
};

/** Read only (an archived project): the chips show, nothing to click. */
export const ReadOnly: Story = {
    args: { canReact: false },
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByRole(
                'button',
                { name: 'Ann Lee reacted with 🎉' },
                WAIT,
            ),
        ).toBeDisabled();
        await expect(
            canvas.queryByRole('button', { name: 'Add a reaction' }),
        ).toBeNull();
    },
};

/** No reaction: nothing at all. */
export const None: Story = {
    args: { reactions: [] },
    play: async ({ canvasElement }) => {
        await expect(
            canvasElement.querySelector('[data-slot="reactions"]'),
        ).toBeNull();
    },
};

/** A read-only workspace: the chips show, nothing to click nor add. */
export const ReadOnlyWorkspace: Story = {
    decorators: [
        (Story) => (
            <WorkspaceContext.Provider
                value={{
                    ready: true,
                    state: 'read_only',
                    workspace: { id: WORKSPACE } as Workspace,
                }}
            >
                <Story />
            </WorkspaceContext.Provider>
        ),
    ],
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByRole(
                'button',
                { name: 'Ann Lee reacted with 🎉' },
                WAIT,
            ),
        ).toBeDisabled();
        await expect(
            canvas.queryByRole('button', { name: 'Add a reaction' }),
        ).toBeNull();
    },
};

/** A custom emoji of the workspace, drawn from a URL (a file needs the API). */
const PARTY_CAT: IEmoji = {
    group: 'custom',
    id: 'custom:party_cat',
    label: 'party_cat',
    order: 0,
    shortcodes: ['party_cat'],
    tags: [],
    url:
        'data:image/svg+xml,' +
        encodeURIComponent(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><rect width="8" height="8" fill="orange"/></svg>',
        ),
};

const withCustom = (Story: React.ComponentType) => (
    <EmojiContext.Provider value={{ ...emojiDefault, custom: [PARTY_CAT] }}>
        <Story />
    </EmojiContext.Provider>
);

/**
 * A custom emoji's reaction as its image (`:shortcode:` its tooltip); one
 * no longer known as its text. The picker reacts with `:shortcode:`.
 */
export const CustomEmoji: Story = {
    args: {
        reactions: [
            { emoji: ':party_cat:', users: [ANN] },
            { emoji: ':gone_cat:', users: [ANN] },
        ],
    },
    decorators: [withCustom],
    play: async ({ args, canvas, canvasElement }) => {
        const chip = await canvas.findByRole(
            'button',
            { name: 'Ann Lee reacted with :party_cat:' },
            WAIT,
        );
        await expect(
            within(chip).getByRole('img', { name: ':party_cat:' }),
        ).toHaveAttribute('title', ':party_cat:');
        await userEvent.click(chip);
        await expect(args.onToggle).toHaveBeenCalledWith(':party_cat:', true);
        await expect(
            canvas.getByRole('button', {
                name: 'Ann Lee reacted with :gone_cat:',
            }),
        ).toHaveTextContent(':gone_cat:');

        const body = within(canvasElement.ownerDocument.body);
        await userEvent.click(
            canvas.getByRole('button', { name: 'Add a reaction' }),
        );
        await userEvent.type(
            await body.findByRole(
                'textbox',
                { name: 'Search emoji' },
                { timeout: 5000 },
            ),
            'party_cat',
        );
        await userEvent.click(
            await body.findByRole('button', { name: 'party_cat' }),
        );
        await expect(args.onToggle).toHaveBeenCalledWith(':party_cat:', true);
        await expect(args.onToggle).toHaveBeenCalledTimes(2);
    },
};

/** A private chat (`custom` off): the picker has no custom emoji. */
export const PrivateChat: Story = {
    args: { custom: false },
    decorators: [withCustom],
    play: async ({ canvas, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Add a reaction' }, WAIT),
        );
        await expect(
            await body.findByText('Smileys & emotion', {}, { timeout: 5000 }),
        ).toBeInTheDocument();
        await expect(body.queryByText('Custom')).toBeNull();
    },
};
