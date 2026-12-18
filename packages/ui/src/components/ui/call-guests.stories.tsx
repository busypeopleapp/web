import * as React from 'react';

import type { IPageGuest } from '@busypeople/lib/guests/page-guests';
import type {
    CallsrestCallOutput as Call,
    ChatsApi,
} from '@busypeople/server/client/api';
import { CallGuests } from '@busypeople/ui/components/call-guests';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import WorkspaceSettingsContext from '@busypeople/ui/hooks/workspace-settings/context';
import settingsDefault from '@busypeople/ui/hooks/workspace-settings/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, screen, userEvent, waitFor, within } from 'storybook/test';

const list = fn();
const invite = fn();
const remove = fn();
const reload = fn();
const api = {
    chatsIdCallsCallIdGuestsGet: list,
    chatsIdCallsCallIdGuestsInvitationDelete: remove,
    chatsIdCallsCallIdGuestsPost: invite,
} as unknown as ChatsApi;

const guest = (
    name: string,
    state: IPageGuest['state'] = 'pending',
): IPageGuest => ({
    can_approve: false,
    created_at: '2026-12-17T10:00:00Z',
    email: `${name}@client.example`,
    expires_at: '2026-12-17T22:00:00Z',
    id: `g-${name}`,
    invited_by: 'me',
    name: '',
    opened_at: null,
    revoked_at: null,
    state,
});

const answer = (guests: IPageGuest[]) => () =>
    Promise.resolve({ data: { list: guests }, status: 200 });

const refusal = (
    status: number,
    type: string,
    message: string,
    fields?: Record<string, string[]>,
) =>
    Object.assign(new Error(type), {
        isAxiosError: true,
        response: { data: { fields, message, type }, status },
    });

const call = {
    chat: 'general',
    id: 'c1',
    participants: [{ device: 'd', user: 'me' }],
    started_by: 'me',
} as unknown as Call;

const meta: Meta<typeof CallGuests> = {
    args: { call, chatId: 'general' },
    beforeEach: () => {
        for (const mock of [list, invite, remove, reload]) mock.mockReset();
        list.mockImplementation(answer([]));
        invite.mockImplementation(answer([]));
        remove.mockResolvedValue({ data: undefined, status: 204 });
    },
    component: CallGuests,
    decorators: [
        (Story) => (
            <APIContext.Provider
                value={{ ...apiDefault, chats: api, ready: true }}
            >
                <WorkspaceContext.Provider
                    value={{
                        ready: true,
                        workspace: { id: 'w1', name: 'Acme' } as Workspace,
                    }}
                >
                    <WorkspaceSettingsContext.Provider
                        value={{
                            ...settingsDefault,
                            guests: { access: 'on', invitationDays: 7 },
                            ready: true,
                            reload,
                        }}
                    >
                        <div style={{ paddingTop: 420 }}>
                            <Story />
                        </div>
                    </WorkspaceSettingsContext.Provider>
                </WorkspaceContext.Provider>
            </APIContext.Provider>
        ),
    ],
    title: 'UI/CallGuests',
};

export default meta;
type Story = StoryObj<typeof CallGuests>;

const openIt = async (canvas: ReturnType<typeof within>) => {
    await userEvent.click(
        canvas.getByRole('button', { name: 'Invite by email' }),
    );
    return within(await screen.findByRole('dialog'));
};

/** Alone in the call: said, and the first people invited. */
export const Invites: Story = {
    play: async ({ canvas }) => {
        const panel = await openIt(canvas);
        await expect(
            await panel.findByText(/^You are alone: the call ends/),
        ).toBeInTheDocument();
        const field = panel.getByLabelText(/^Email addresses/);
        await userEvent.type(field, 'joe@client.example, nope');
        await userEvent.click(panel.getByRole('button', { name: 'Invite' }));
        await expect(
            await panel.findByText('nope is not a valid email address.'),
        ).toBeVisible();
        await expect(invite).not.toHaveBeenCalled();
        await userEvent.clear(field);
        list.mockImplementation(answer([guest('joe')]));
        await userEvent.type(field, 'Joe@client.example{Enter}');
        await expect(
            await panel.findByRole('listitem', { name: 'joe@client.example' }),
        ).toBeVisible();
        await expect(invite).toHaveBeenCalledWith('w1', 'general', 'c1', {
            emails: ['joe@client.example'],
        });
        await expect(panel.queryByText(/^You are alone/)).toBeNull();
    },
};

/** No more than five: those revoked don't count, nor a new link. */
export const FiveAtMost: Story = {
    beforeEach: () => {
        list.mockImplementation(
            answer([
                ...['a', 'b', 'c', 'd'].map((n) => guest(n)),
                guest('gone', 'revoked'),
            ]),
        );
    },
    play: async ({ canvas }) => {
        const panel = await openIt(canvas);
        await expect(await panel.findAllByRole('listitem')).toHaveLength(4);
        const field = panel.getByLabelText(/^Email addresses/);
        await userEvent.type(
            field,
            'a@client.example e@client.example f@client.example{Enter}',
        );
        await expect(
            await panel.findByText(
                'You can invite 1 more person to this call.',
            ),
        ).toBeVisible();
        await expect(invite).not.toHaveBeenCalled();
        list.mockImplementation(
            answer(['a', 'b', 'c', 'd', 'e'].map((n) => guest(n))),
        );
        await userEvent.clear(field);
        await userEvent.type(field, 'a@client.example e@client.example{Enter}');
        await expect(
            await panel.findByText(/^A call takes 5 people from outside/),
        ).toBeVisible();
        await expect(panel.queryByRole('textbox')).toBeNull();
    },
};

/** Refused by the server: the reason, where it belongs. */
export const Refused: Story = {
    play: async ({ canvas }) => {
        const panel = await openIt(canvas);
        const field = panel.getByLabelText(/^Email addresses/);
        invite.mockRejectedValueOnce(
            refusal(422, 'InvalidRequest', 'Invalid request', {
                emails: ['ada@acme.example is a member of the workspace'],
            }),
        );
        await userEvent.type(field, 'ada@acme.example{Enter}');
        await expect(
            await panel.findByText(
                'ada@acme.example is a member of the workspace',
            ),
        ).toBeVisible();
        invite.mockRejectedValueOnce(
            refusal(429, 'GuestLimitMember', 'You sent too many invitations.'),
        );
        await userEvent.type(field, '{Enter}');
        await expect(
            await panel.findByText('You sent too many invitations.'),
        ).toBeVisible();
    },
};

/** Revoked, after a confirmation. */
export const Revokes: Story = {
    beforeEach: () => {
        list.mockImplementation(answer([guest('joe', 'accepted')]));
    },
    play: async ({ canvas }) => {
        const panel = await openIt(canvas);
        await userEvent.click(
            await panel.findByRole('button', {
                name: 'Revoke the invitation of joe@client.example',
            }),
        );
        list.mockImplementation(answer([guest('joe', 'revoked')]));
        const confirm = within(await screen.findByRole('alertdialog'));
        const buttons = confirm.getAllByRole('button');
        await userEvent.click(buttons[buttons.length - 1]);
        await waitFor(() =>
            expect(remove).toHaveBeenCalledWith('w1', 'general', 'c1', 'g-joe'),
        );
        await waitFor(() =>
            expect(
                screen.queryByRole('listitem', { name: 'joe@client.example' }),
            ).toBeNull(),
        );
    },
};
