import * as React from 'react';

import type { IPageGuest } from '@busypeople/lib/guests/page-guests';
import type { GuestAccess } from '@busypeople/lib/guests/settings';
import type { DocumentsApi } from '@busypeople/server/client/api';
import { PageGuests } from '@busypeople/ui/components/page-guests';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import WorkspaceSettingsContext from '@busypeople/ui/hooks/workspace-settings/context';
import settingsDefault from '@busypeople/ui/hooks/workspace-settings/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, screen, userEvent, waitFor, within } from 'storybook/test';

const pageGuests = {
    documentsDocumentIdGuestsGet: fn(),
    documentsDocumentIdGuestsIdDelete: fn(),
    documentsDocumentIdGuestsPost: fn(),
};
const reload = fn();

const guest = (
    email: string,
    changes: Partial<IPageGuest> = {},
): IPageGuest => ({
    can_approve: true,
    created_at: '2026-12-14T10:00:00Z',
    email,
    expires_at: '2026-12-21T10:00:00Z',
    id: `g-${email}`,
    invited_by: 'u1',
    name: '',
    opened_at: null,
    revoked_at: null,
    state: 'pending',
    ...changes,
});

const everyState = [
    guest('noah@client.example'),
    guest('lena@client.example', {
        can_approve: false,
        name: 'Lena Fischer',
        opened_at: '2026-12-15T10:00:00Z',
        state: 'accepted',
    }),
    guest('omar@partner.example', {
        can_approve: false,
        expires_at: '2026-12-05T10:00:00Z',
        state: 'expired',
    }),
    guest('ines@partner.example', {
        revoked_at: '2026-12-10T10:00:00Z',
        state: 'revoked',
    }),
];

const answer = (data: unknown) => Promise.resolve({ data, status: 200 });

/** A refusal as the API client throws it. */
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

interface IArgs {
    access: GuestAccess;
    admin: boolean;
    approvals: boolean;
    readOnly: boolean;
}

const Harness = ({ access, admin, approvals, readOnly }: IArgs) => (
    <APIContext.Provider
        value={{
            ...apiDefault,
            documents: pageGuests as unknown as DocumentsApi,
            ready: true,
        }}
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
                    documents: { ...settingsDefault.documents, approvals },
                    guests: { access, invitationDays: 7 },
                    ready: true,
                    reload,
                }}
            >
                <div style={{ maxWidth: 520 }}>
                    <PageGuests
                        admin={admin}
                        documentId="d1"
                        readOnly={readOnly}
                        settingsLink={<a href="#setting">Open the setting</a>}
                    />
                </div>
            </WorkspaceSettingsContext.Provider>
        </WorkspaceContext.Provider>
    </APIContext.Provider>
);

const meta: Meta<typeof Harness> = {
    args: { access: 'on', admin: false, approvals: true, readOnly: false },
    beforeEach: () => {
        reload.mockReset();
        for (const mock of Object.values(pageGuests)) mock.mockReset();
        pageGuests.documentsDocumentIdGuestsGet.mockImplementation(() =>
            answer({ list: everyState }),
        );
        pageGuests.documentsDocumentIdGuestsIdDelete.mockImplementation(() =>
            answer(undefined),
        );
        pageGuests.documentsDocumentIdGuestsPost.mockImplementation(() =>
            answer({ list: [] }),
        );
    },
    component: Harness,
    title: 'UI/PageGuests',
};

export default meta;
type Story = StoryObj<typeof Harness>;
type Canvas = ReturnType<typeof within>;

const row = async (canvas: Canvas, email: string) =>
    within(await canvas.findByRole('listitem', { name: email }));
const emails = (canvas: Canvas) => canvas.findByLabelText(/Email addresses/);
const submit = (canvas: Canvas) =>
    userEvent.click(canvas.getByRole('button', { name: 'Invite' }));

/** Pending and accepted at once; expired and revoked on demand. */
export const Default: Story = {
    play: async ({ canvas }) => {
        const pending = await row(canvas, 'noah@client.example');
        await expect(pending.getByText('Pending')).toBeVisible();
        await expect(pending.getByText('Can approve')).toBeVisible();
        const accepted = await row(canvas, 'lena@client.example');
        await expect(accepted.getByText('Lena Fischer')).toBeVisible();
        await expect(accepted.getByText('Accepted')).toBeVisible();
        await expect(accepted.queryByText('Can approve')).toBeNull();
        await expect(canvas.queryByText('Expired')).toBeNull();

        await userEvent.click(
            canvas.getByRole('button', { name: 'Expired or revoked (2)' }),
        );
        const expired = await row(canvas, 'omar@partner.example');
        await expect(expired.getByText('Expired')).toBeVisible();
        const revoked = await row(canvas, 'ines@partner.example');
        await expect(revoked.getByText('Revoked')).toBeVisible();
        await expect(
            revoked.queryByRole('button', { name: /Revoke/ }),
        ).toBeNull();
    },
};

/** Several addresses at once; "can approve" is on unless turned off. */
export const Invites: Story = {
    play: async ({ canvas }) => {
        const field = await emails(canvas);
        await userEvent.type(field, 'Ana@a.example, bo@b.example');
        await submit(canvas);
        const post = pageGuests.documentsDocumentIdGuestsPost;
        await waitFor(() =>
            expect(post).toHaveBeenLastCalledWith('w1', 'd1', {
                can_approve: true,
                emails: ['ana@a.example', 'bo@b.example'],
            }),
        );
        // Cleared, and the list read again.
        await waitFor(() => expect(field).toHaveValue(''));
        await expect(
            pageGuests.documentsDocumentIdGuestsGet,
        ).toHaveBeenCalledTimes(2);

        await userEvent.type(field, 'cy@c.example');
        await userEvent.click(canvas.getByRole('switch'));
        await submit(canvas);
        await waitFor(() =>
            expect(post).toHaveBeenLastCalledWith('w1', 'd1', {
                can_approve: false,
                emails: ['cy@c.example'],
            }),
        );
    },
};

/** Checked before anything is sent: each wrong address is named. */
export const RefusesWrongAddresses: Story = {
    play: async ({ canvas }) => {
        const field = await emails(canvas);
        await userEvent.type(field, 'ana@a.example, nope');
        await submit(canvas);
        await expect(
            await canvas.findByText('nope is not a valid email address.'),
        ).toBeVisible();
        await userEvent.clear(field);
        await userEvent.click(field);
        await userEvent.paste(
            Array.from({ length: 21 }, (_, i) => `p${i}@a.example`).join(' '),
        );
        await submit(canvas);
        await expect(
            await canvas.findByText('Invite 20 people at most at once.'),
        ).toBeVisible();
        await expect(
            pageGuests.documentsDocumentIdGuestsPost,
        ).not.toHaveBeenCalled();
    },
};

/** A member's address: said on the field, what was typed kept. */
export const RefusesMember: Story = {
    play: async ({ canvas }) => {
        const message =
            'ada@acme.example is a member of the workspace: invite them as a member';
        pageGuests.documentsDocumentIdGuestsPost.mockRejectedValue(
            refusal(422, 'InvalidRequest', 'invalid request', {
                emails: [message],
            }),
        );
        const field = await emails(canvas);
        await userEvent.type(field, 'ada@acme.example');
        await submit(canvas);
        await expect(await canvas.findByText(message)).toBeVisible();
        await expect(field).toHaveAttribute('aria-invalid', 'true');
        await expect(field).toHaveValue('ada@acme.example');
        await expect(canvas.queryByText('invalid request')).toBeNull();
    },
};

/** Too many invitations today: the API says so, what was typed kept. */
export const SendingLimit: Story = {
    play: async ({ canvas }) => {
        const message = 'You invited too many people by email today';
        pageGuests.documentsDocumentIdGuestsPost.mockRejectedValue(
            refusal(429, 'GuestLimitMember', message),
        );
        const field = await emails(canvas);
        await userEvent.type(field, 'ana@a.example');
        await submit(canvas);
        await expect(await canvas.findByText(message)).toBeVisible();
        await expect(field).toHaveValue('ana@a.example');
        await expect(reload).not.toHaveBeenCalled();
    },
};

/** Turned off while the dialog was open: the settings are read again. */
export const TurnedOffMeanwhile: Story = {
    play: async ({ canvas }) => {
        pageGuests.documentsDocumentIdGuestsPost.mockRejectedValue(
            refusal(403, 'GuestAccessDisabled', 'Guest access is turned off'),
        );
        await userEvent.type(await emails(canvas), 'ana@a.example');
        await submit(canvas);
        await waitFor(() => expect(reload).toHaveBeenCalledOnce());
    },
};

/** Revoked after a confirmation only. */
export const Revokes: Story = {
    play: async ({ canvas }) => {
        const revoke = pageGuests.documentsDocumentIdGuestsIdDelete;
        const pending = await row(canvas, 'noah@client.example');
        const button = pending.getByRole('button', { name: /^Revoke/ });
        await userEvent.click(button);
        const dialog = within(await screen.findByRole('alertdialog'));
        // Once open: it fades in.
        await waitFor(() =>
            expect(
                dialog.getByText(
                    'Revoke the invitation of noah@client.example?',
                ),
            ).toBeVisible(),
        );
        await userEvent.click(dialog.getByRole('button', { name: 'Cancel' }));
        await waitFor(() =>
            expect(screen.queryByRole('alertdialog')).toBeNull(),
        );
        await expect(revoke).not.toHaveBeenCalled();

        await userEvent.click(button);
        await userEvent.click(
            await screen.findByRole('button', { name: 'Confirm' }),
        );
        await waitFor(() =>
            expect(revoke).toHaveBeenCalledWith(
                'w1',
                'd1',
                'g-noah@client.example',
            ),
        );
        await waitFor(() =>
            expect(
                pageGuests.documentsDocumentIdGuestsGet,
            ).toHaveBeenCalledTimes(2),
        );
    },
};

/** Invited again as they were: while the invitation works, or once over. */
export const SendsANewLink: Story = {
    play: async ({ canvas }) => {
        await userEvent.click(
            await canvas.findByRole('button', {
                name: 'Send a new link to noah@client.example',
            }),
        );
        await waitFor(() =>
            expect(
                pageGuests.documentsDocumentIdGuestsPost,
            ).toHaveBeenCalledWith('w1', 'd1', {
                can_approve: true,
                emails: ['noah@client.example'],
            }),
        );
        await userEvent.click(
            await canvas.findByRole('button', { name: /^Expired or revoked/ }),
        );
        await userEvent.click(
            await canvas.findByRole('button', {
                name: 'Send a new link to omar@partner.example',
            }),
        );
        await waitFor(() =>
            expect(
                pageGuests.documentsDocumentIdGuestsPost,
            ).toHaveBeenLastCalledWith('w1', 'd1', {
                can_approve: false,
                emails: ['omar@partner.example'],
            }),
        );
    },
};

/** Without approvals in the workspace: not offered, so not given. */
export const WithoutApprovals: Story = {
    args: { approvals: false },
    play: async ({ canvas }) => {
        await userEvent.type(await emails(canvas), 'ana@a.example');
        await expect(canvas.queryByText('Can approve')).toBeNull();
        await submit(canvas);
        await waitFor(() =>
            expect(
                pageGuests.documentsDocumentIdGuestsPost,
            ).toHaveBeenCalledWith('w1', 'd1', {
                can_approve: false,
                emails: ['ana@a.example'],
            }),
        );
    },
};

const noForm = async (canvas: Canvas) => {
    // Those invited are still shown, and revoked.
    const pending = await row(canvas, 'noah@client.example');
    await expect(
        pending.getByRole('button', { name: /^Revoke/ }),
    ).toBeVisible();
    await expect(canvas.queryByLabelText(/Email addresses/)).toBeNull();
};

/** Off in the workspace: an admin goes and turns it on. */
export const OffForAdmin: Story = {
    args: { access: 'off', admin: true },
    play: async ({ canvas }) => {
        await noForm(canvas);
        await expect(
            canvas.getByRole('link', { name: 'Open the setting' }),
        ).toBeVisible();
    },
};

export const OffForMember: Story = {
    args: { access: 'off' },
    play: async ({ canvas }) => {
        await noForm(canvas);
        await expect(
            canvas.getByText(/Ask a workspace admin to turn it on/),
        ).toBeVisible();
        await expect(canvas.queryByRole('link')).toBeNull();
    },
};

export const OffOnInstance: Story = {
    args: { access: 'instance', admin: true },
    play: async ({ canvas }) => {
        await noForm(canvas);
        await expect(
            canvas.getByText('Guest access is turned off on this instance.'),
        ).toBeVisible();
        await expect(canvas.queryByRole('link')).toBeNull();
    },
};

export const NotInPlan: Story = {
    args: { access: 'plan', admin: true },
    play: async ({ canvas }) => {
        await noForm(canvas);
        await expect(
            canvas.getByText(
                'This workspace’s plan doesn’t include guest access.',
            ),
        ).toBeVisible();
    },
};

/** A read-only workspace: nobody invited, but still revoked. */
export const ReadOnly: Story = {
    args: { readOnly: true },
    play: async ({ canvas }) => noForm(canvas),
};

/** A server without guest access: nothing, and nothing asked. */
export const UnknownToServer: Story = {
    args: { access: 'unknown' },
    play: async ({ canvas }) => {
        await expect(canvas.queryByText('External people')).toBeNull();
        await expect(
            pageGuests.documentsDocumentIdGuestsGet,
        ).not.toHaveBeenCalled();
    },
};
