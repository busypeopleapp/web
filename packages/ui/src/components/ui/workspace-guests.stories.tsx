import type {
    GuestsApi,
    GuestsInvitationOutput,
} from '@busypeople/server/client/api';
import { WorkspaceGuests } from '@busypeople/ui/components/workspace-guests';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, screen, userEvent, waitFor, within } from 'storybook/test';

const guestsGet = fn();
const guestsIdDelete = fn();

const guest = (
    email: string,
    changes: Partial<GuestsInvitationOutput>,
): GuestsInvitationOutput => ({
    can_approve: false,
    chat: null,
    created_at: '2026-12-14T10:00:00Z',
    document: null,
    email,
    event: null,
    expires_at: '2026-12-21T10:00:00Z',
    id: `g-${email}`,
    invited_by: null,
    kind: 'call',
    name: '',
    opened_at: null,
    revoked_at: null,
    state: 'pending',
    ...changes,
});

const all = [
    guest('lena@client.example', {
        document: { id: 'd1', name: 'Services contract' },
        kind: 'page',
        name: 'Lena Fischer',
        state: 'accepted',
    }),
    guest('noah@client.example', { chat: { id: 'c1', name: 'general' } }),
    guest('zoe@client.example', {
        event: { id: 'e1', title: 'Weekly review' },
        expires_at: null,
    }),
    guest('omar@partner.example', {
        event: { id: 'e2', title: null },
        state: 'expired',
    }),
    guest('ines@partner.example', {
        document: { id: 'd2', name: '' },
        kind: 'page',
        revoked_at: '2026-12-10T10:00:00Z',
        state: 'revoked',
    }),
];

const Harness = () => (
    <APIContext.Provider
        value={{
            ...apiDefault,
            guests: { guestsGet, guestsIdDelete } as unknown as GuestsApi,
            ready: true,
        }}
    >
        <WorkspaceContext.Provider
            value={{
                ready: true,
                workspace: { id: 'w1', name: 'Acme' } as Workspace,
            }}
        >
            <WorkspaceGuests />
        </WorkspaceContext.Provider>
    </APIContext.Provider>
);

const meta: Meta<typeof Harness> = {
    beforeEach: () => {
        guestsGet.mockReset();
        guestsGet.mockImplementation(
            (_workspace: string, _range: string, state?: string) =>
                Promise.resolve({
                    data: {
                        list: all.filter((g) => !state || g.state === state),
                    },
                    status: 200,
                }),
        );
        guestsIdDelete.mockReset();
        guestsIdDelete.mockResolvedValue({ status: 204 });
    },
    component: Harness,
    title: 'UI/WorkspaceGuests',
};

export default meta;
type Story = StoryObj<typeof Harness>;

const row = async (canvas: ReturnType<typeof within>, email: string) =>
    within(await canvas.findByRole('listitem', { name: email }));

/** A page, a channel's call, an event's, and a private one, not named. */
export const Default: Story = {
    play: async ({ canvas }) => {
        const lena = await row(canvas, 'lena@client.example');
        await expect(lena.getByText('Lena Fischer')).toBeVisible();
        await expect(
            lena.getByRole('link', { name: 'Services contract' }),
        ).toHaveAttribute('href', '/docs/d1');
        const noah = await row(canvas, 'noah@client.example');
        await expect(
            noah.getByRole('link', { name: 'Call in general' }),
        ).toHaveAttribute('href', '/chats/c1');
        // An endless series: no date it ends on.
        const zoe = await row(canvas, 'zoe@client.example');
        await expect(zoe.getByText('Weekly review')).toBeVisible();
        await expect(zoe.queryByText(/until/)).toBeNull();
        const omar = await row(canvas, 'omar@partner.example');
        await expect(omar.getByText('A private event')).toBeVisible();
        await expect(omar.queryByRole('button')).toBeNull();
        const ines = await row(canvas, 'ines@partner.example');
        await expect(ines.getByText('Untitled')).toBeVisible();
        await expect(ines.getByText(/^Revoked on/)).toBeVisible();
    },
};

/** One state only, asked to the API. */
export const Filters: Story = {
    play: async ({ canvas }) => {
        await row(canvas, 'lena@client.example');
        await userEvent.click(canvas.getByRole('combobox', { name: 'State' }));
        await userEvent.click(
            await screen.findByRole('option', { name: 'Pending' }),
        );
        await waitFor(() =>
            expect(guestsGet).toHaveBeenLastCalledWith(
                'w1',
                'items=0-49',
                'pending',
            ),
        );
        await waitFor(() =>
            expect(canvas.getAllByRole('listitem')).toHaveLength(2),
        );
    },
};

/** Revoked after a confirmation: said so, at the same place. */
export const Revokes: Story = {
    play: async ({ canvas }) => {
        const lena = await row(canvas, 'lena@client.example');
        await userEvent.click(lena.getByRole('button', { name: /^Revoke/ }));
        await expect(guestsIdDelete).not.toHaveBeenCalled();
        await userEvent.click(
            await screen.findByRole('button', { name: 'Confirm' }),
        );
        await waitFor(() =>
            expect(guestsIdDelete).toHaveBeenCalledWith(
                'w1',
                'g-lena@client.example',
            ),
        );
        await expect(await lena.findByText('Revoked')).toBeVisible();
        await expect(lena.queryByRole('button')).toBeNull();
        await expect(guestsGet).toHaveBeenCalledOnce();
    },
};

/** It failed: said, and nothing changed. */
export const RevokeFails: Story = {
    play: async ({ canvas }) => {
        guestsIdDelete.mockRejectedValue(new Error('down'));
        const lena = await row(canvas, 'lena@client.example');
        await userEvent.click(lena.getByRole('button', { name: /^Revoke/ }));
        await userEvent.click(
            await screen.findByRole('button', { name: 'Confirm' }),
        );
        await expect(
            await canvas.findByText('The invitation could not be revoked.'),
        ).toBeVisible();
        await expect(lena.getByText('Accepted')).toBeVisible();
    },
};

export const Empty: Story = {
    beforeEach: () => {
        guestsGet.mockResolvedValue({ data: { list: [] }, status: 200 });
    },
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByText(
                'Nobody from outside the workspace was invited.',
            ),
        ).toBeVisible();
    },
};
