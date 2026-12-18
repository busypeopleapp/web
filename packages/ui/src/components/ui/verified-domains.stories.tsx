import type {
    WorkspacesApi,
    WorkspacesDomainOutput,
} from '@busypeople/server/client/api';
import { VerifiedDomains } from '@busypeople/ui/components/verified-domains';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

const workspaces = {
    workspacesDomainsDomainIdDelete: fn(),
    workspacesDomainsDomainIdVerifyPost: fn(),
    workspacesDomainsGet: fn(),
    workspacesDomainsPost: fn(),
};

function domain(
    name: string,
    changes: Partial<WorkspacesDomainOutput> = {},
): WorkspacesDomainOutput {
    return {
        created: '2026-12-01T10:00:00Z',
        domain: name,
        id: `d-${name}`,
        last_checked_at: null,
        record_name: `_busypeople-verification.${name}`,
        record_value: `busypeople-verification=${name}-token`,
        status: 'pending',
        suspended_at: null,
        verified_at: null,
        ...changes,
    };
}

const verified = domain('acme.com', {
    last_checked_at: '2026-12-10T06:00:00Z',
    status: 'verified',
    verified_at: '2026-12-02T10:00:00Z',
});
const pending = domain('acme.io');
const suspended = domain('acme.org', {
    last_checked_at: '2026-12-10T06:00:00Z',
    status: 'suspended',
    suspended_at: '2026-12-09T06:00:00Z',
    verified_at: '2026-12-02T10:00:00Z',
});
const idn = domain('xn--mnchen-3ya.de');

/** A refusal as the API client throws it. */
function refusal(
    type: string,
    status: number,
    extra: { details?: string[]; fields?: Record<string, string[]> } = {},
) {
    return Object.assign(new Error(type), {
        response: { data: { message: type, type, ...extra }, status },
    });
}

const answer = (data: unknown) => Promise.resolve({ data, status: 200 });

const meta: Meta<typeof VerifiedDomains> = {
    beforeEach: () => {
        for (const mock of Object.values(workspaces)) mock.mockReset();
        workspaces.workspacesDomainsGet.mockImplementation(() =>
            answer({ list: [verified, pending, suspended] }),
        );
        workspaces.workspacesDomainsPost.mockImplementation(
            (_w: string, body: { domain: string }) =>
                answer(domain(body.domain)),
        );
        workspaces.workspacesDomainsDomainIdVerifyPost.mockImplementation(() =>
            answer({ ...pending, status: 'verified' }),
        );
        workspaces.workspacesDomainsDomainIdDelete.mockImplementation(() =>
            answer(null),
        );
    },
    component: VerifiedDomains,
    decorators: [
        (Story) => (
            <APIContext.Provider
                value={{
                    ...apiDefault,
                    ready: true,
                    workspaces: workspaces as unknown as WorkspacesApi,
                }}
            >
                <WorkspaceContext.Provider
                    value={{
                        ready: true,
                        workspace: { id: 'w1', name: 'Acme' } as Workspace,
                    }}
                >
                    <div style={{ maxWidth: 720 }}>
                        <Story />
                    </div>
                </WorkspaceContext.Provider>
            </APIContext.Provider>
        ),
    ],
    title: 'UI/VerifiedDomains',
};

export default meta;
type Story = StoryObj<typeof VerifiedDomains>;

const item = async (
    canvas: ReturnType<typeof within>,
    name: string,
): Promise<ReturnType<typeof within>> =>
    within(await canvas.findByRole('listitem', { name }));

/**
 * Each status: a verified domain (its record on demand), a pending one
 * (its record and Verify) and a suspended one (why, and Verify).
 */
export const Default: Story = {
    play: async ({ canvas }) => {
        const ok = await item(canvas, 'acme.com');
        await expect(ok.getByText('Verified')).toBeVisible();
        await expect(ok.getByText(/^Verified on /)).toBeVisible();
        await expect(ok.getByText(/^Last checked on /)).toBeVisible();
        await expect(ok.queryByRole('button', { name: 'Verify' })).toBeNull();
        await expect(
            ok.queryByText('_busypeople-verification.acme.com'),
        ).toBeNull();

        const waiting = await item(canvas, 'acme.io');
        await expect(waiting.getByText('Pending')).toBeVisible();
        await expect(
            waiting.getByText('_busypeople-verification.acme.io'),
        ).toBeVisible();
        await expect(
            waiting.getByText('busypeople-verification=acme.io-token'),
        ).toBeVisible();
        await expect(
            waiting.getByText(
                'Some DNS providers want only the part before the domain: _busypeople-verification',
            ),
        ).toBeVisible();
        await expect(waiting.queryByText(/^Last checked on /)).toBeNull();
        await expect(
            waiting.getByRole('button', { name: 'Verify' }),
        ).toBeVisible();

        const off = await item(canvas, 'acme.org');
        await expect(off.getByText('Suspended')).toBeVisible();
        await expect(off.getByText(/^Suspended on /)).toBeVisible();
        await expect(
            off.getByText(/could not find the verification record/),
        ).toBeVisible();
        await expect(off.getByRole('button', { name: 'Verify' })).toBeVisible();
    },
};

/** A verified domain's record stays reachable: it must stay in place. */
export const VerifiedRecord: Story = {
    play: async ({ canvas }) => {
        const ok = await item(canvas, 'acme.com');
        await userEvent.click(
            ok.getByRole('button', { name: 'Verification record' }),
        );
        await expect(
            await ok.findByText('_busypeople-verification.acme.com'),
        ).toBeVisible();
        await expect(ok.getByText(/checked again every day/)).toBeVisible();
    },
};

/** An internationalized domain reads in Unicode, its ASCII form below. */
export const Internationalized: Story = {
    beforeEach: () => {
        workspaces.workspacesDomainsGet.mockImplementation(() =>
            answer({ list: [idn] }),
        );
    },
    play: async ({ canvas }) => {
        const it = await item(canvas, 'münchen.de');
        await expect(it.getByText('xn--mnchen-3ya.de')).toBeVisible();
    },
};

/** No domain yet: the form only. */
export const Empty: Story = {
    beforeEach: () => {
        workspaces.workspacesDomainsGet.mockImplementation(() =>
            answer({ list: [] }),
        );
    },
    play: async ({ canvas }) => {
        await expect(await canvas.findByText('No domain yet.')).toBeVisible();
    },
};

/** Added, then the list read again. */
export const Adds: Story = {
    play: async ({ canvas }) => {
        await userEvent.type(
            await canvas.findByLabelText(/Domain name/),
            ' example.org ',
        );
        await userEvent.click(canvas.getByRole('button', { name: 'Add' }));
        await waitFor(() =>
            expect(workspaces.workspacesDomainsPost).toHaveBeenCalledWith(
                'w1',
                { domain: 'example.org' },
            ),
        );
        await waitFor(() =>
            expect(workspaces.workspacesDomainsGet).toHaveBeenCalledTimes(2),
        );
    },
};

/** Already added (409): said on the field. */
export const AlreadyAdded: Story = {
    play: async ({ canvas }) => {
        workspaces.workspacesDomainsPost.mockRejectedValueOnce(
            refusal('Conflict', 409),
        );
        await userEvent.type(
            await canvas.findByLabelText(/Domain name/),
            'acme.com',
        );
        await userEvent.click(canvas.getByRole('button', { name: 'Add' }));
        await expect(
            await canvas.findByText('This domain is already added.'),
        ).toBeVisible();
    },
};

/** Not a domain name, or too many (422): the server's message. */
export const Refused: Story = {
    play: async ({ canvas }) => {
        workspaces.workspacesDomainsPost.mockRejectedValueOnce(
            refusal('InvalidRequest', 422, {
                fields: { domain: ['at most 20 domains'] },
            }),
        );
        await userEvent.type(
            await canvas.findByLabelText(/Domain name/),
            'acme.net',
        );
        await userEvent.click(canvas.getByRole('button', { name: 'Add' }));
        await expect(
            await canvas.findByText(/at most 20 domains/i),
        ).toBeVisible();
    },
};

/** Verified: the list read again. */
export const Verifies: Story = {
    play: async ({ canvas }) => {
        const waiting = await item(canvas, 'acme.io');
        await userEvent.click(waiting.getByRole('button', { name: 'Verify' }));
        await waitFor(() =>
            expect(
                workspaces.workspacesDomainsDomainIdVerifyPost,
            ).toHaveBeenCalledWith('w1', 'd-acme.io'),
        );
        await waitFor(() =>
            expect(workspaces.workspacesDomainsGet).toHaveBeenCalledTimes(2),
        );
    },
};

/** The record not found: try again, DNS changes take time. */
export const RecordNotFound: Story = {
    play: async ({ canvas }) => {
        workspaces.workspacesDomainsDomainIdVerifyPost.mockRejectedValueOnce(
            refusal('DomainNotVerified', 422),
        );
        const waiting = await item(canvas, 'acme.io');
        await userEvent.click(waiting.getByRole('button', { name: 'Verify' }));
        await expect(
            await waiting.findByText(/can take time to propagate/),
        ).toBeVisible();
    },
};

/** The DNS did not answer (in the details): try again later. */
export const DnsDidNotAnswer: Story = {
    play: async ({ canvas }) => {
        workspaces.workspacesDomainsDomainIdVerifyPost.mockRejectedValueOnce(
            refusal('DomainNotVerified', 422, {
                details: ['the DNS did not answer'],
            }),
        );
        const waiting = await item(canvas, 'acme.io');
        await userEvent.click(waiting.getByRole('button', { name: 'Verify' }));
        await expect(await waiting.findByText(/did not answer/)).toBeVisible();
    },
};

/** Another workspace verified it first (409 DomainTaken). */
export const Taken: Story = {
    play: async ({ canvas }) => {
        workspaces.workspacesDomainsDomainIdVerifyPost.mockRejectedValueOnce(
            refusal('DomainTaken', 409),
        );
        const waiting = await item(canvas, 'acme.io');
        await userEvent.click(waiting.getByRole('button', { name: 'Verify' }));
        await expect(
            await waiting.findByText(
                'Another workspace has already verified this domain.',
            ),
        ).toBeVisible();
    },
};

/** Removed once confirmed. */
export const Removes: Story = {
    play: async ({ canvas, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const ok = await item(canvas, 'acme.com');
        await userEvent.click(ok.getByRole('button', { name: 'Remove' }));
        const message = await body.findByText(
            /can no longer sign in emails of this domain/,
        );
        await waitFor(() => expect(message).toBeVisible());
        await userEvent.click(
            await body.findByRole('button', { name: 'Confirm' }),
        );
        await waitFor(() =>
            expect(
                workspaces.workspacesDomainsDomainIdDelete,
            ).toHaveBeenCalledWith('w1', 'd-acme.com'),
        );
    },
};

/** A read-only workspace: the list only. */
export const ReadOnly: Story = {
    args: { readOnly: true },
    play: async ({ canvas }) => {
        await canvas.findByRole('listitem', { name: 'acme.com' });
        await expect(
            canvas.queryByRole('button', { name: 'Remove' }),
        ).toBeNull();
        await expect(
            canvas.queryByRole('button', { name: 'Verify' }),
        ).toBeNull();
        await expect(canvas.queryByLabelText(/Domain name/)).toBeNull();
    },
};
