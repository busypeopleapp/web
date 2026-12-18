import * as React from 'react';

import { oauthMockLogo, oauthMockRequest } from '@busypeople/lib/mocks/oauth';
import type {
    OauthApi,
    OauthRequestOutput,
} from '@busypeople/server/client/api';
import { OAuthConsent } from '@busypeople/ui/components/oauth-consent';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

/** A service error, as the API client throws it. */
const serviceError = (status: number, type: string) =>
    Object.assign(new Error(`status ${status}`), {
        response: { data: { message: '', type }, status },
    });

const navigate = fn();
const get = fn();
const post = fn();

/** Providers answering the request with `request` (or failing with it). */
const withRequest =
    (request: Error | OauthRequestOutput) => (Story: React.ComponentType) => {
        get.mockImplementation(() =>
            request instanceof Error
                ? Promise.reject(request)
                : Promise.resolve({ data: request }),
        );
        return (
            <APIContext.Provider
                value={{
                    ...apiDefault,
                    oauth: {
                        oauthRequestsIdGet: get,
                        oauthRequestsIdPost: post,
                    } as unknown as OauthApi,
                    ready: true,
                }}
            >
                <WorkspaceContext.Provider
                    value={{
                        ready: true,
                        workspace: { id: 'w1', name: 'Acme' } as Workspace,
                    }}
                >
                    <Story />
                </WorkspaceContext.Provider>
            </APIContext.Provider>
        );
    };

const meta: Meta<typeof OAuthConsent> = {
    args: { admin: false, navigate, requestId: 'demo' },
    beforeEach: () => {
        navigate.mockReset();
        get.mockReset();
        post.mockReset();
        post.mockResolvedValue({
            data: { redirect_url: 'https://claude.ai/callback?code=x' },
        });
    },
    component: OAuthConsent,
    title: 'UI/OAuthConsent',
};

export default meta;
type Story = StoryObj<typeof OAuthConsent>;

/**
 * What the app asks for; Approve gives all of it, once (a
 * second click sends nothing), then leaves for the app.
 */
export const Approves: Story = {
    decorators: [withRequest(oauthMockRequest())],
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByText('Claude wants to access Acme as you'),
        ).toBeInTheDocument();
        await expect(
            canvas.getByText('It will send you back to claude.ai.'),
        ).toBeInTheDocument();
        await expect(
            canvas.getByText('It asks to reach: MCP server.'),
        ).toBeInTheDocument();
        // The base scope: checked for good. The other: checked to start.
        const read = canvas.getByRole('checkbox', {
            name: /Read your projects/,
        });
        await expect(read).toBeChecked();
        await expect(read).toBeDisabled();
        const write = canvas.getByRole('checkbox', {
            name: /Also create and update tasks/,
        });
        await expect(write).toBeChecked();
        await expect(write).toBeEnabled();
        const invite = canvas.getByRole('checkbox', {
            name: 'Invite people from outside the workspace by email',
        });
        await expect(invite).toBeChecked();
        await expect(invite).toBeEnabled();
        // Reading and acting: the link goes both ways.
        await expect(
            canvas.getByRole('img', {
                name: 'Claude reads from and acts in BusyPeople',
            }),
        ).toHaveAttribute('data-write', 'true');
        const approve = canvas.getByRole('button', { name: 'Approve' });
        await userEvent.dblClick(approve);
        await waitFor(() =>
            expect(navigate).toHaveBeenCalledWith(
                'https://claude.ai/callback?code=x',
            ),
        );
        await expect(post).toHaveBeenCalledTimes(1);
        await expect(post).toHaveBeenCalledWith('w1', 'demo', {
            approve: true,
            scopes: ['mcp:read', 'mcp:write', 'mcp:invite'],
        });
        // Still waiting for the browser to leave: nothing more to click.
        await expect(approve).toBeDisabled();
        await expect(
            canvas.getByRole('button', { name: 'Deny' }),
        ).toBeDisabled();
    },
};

/**
 * Writing unchecked: struck out, a warning, a one-way link and only reading
 * approved.
 */
export const ApprovesReadOnly: Story = {
    decorators: [withRequest(oauthMockRequest())],
    play: async ({ canvas }) => {
        await userEvent.click(
            await canvas.findByRole('checkbox', {
                name: /Also create and update tasks/,
            }),
        );
        await expect(
            canvas
                .getByText(/Also create and update tasks/)
                .closest('[data-scope]'),
        ).toHaveAttribute('data-granted', 'false');
        await expect(
            canvas.getByText(/what you left unchecked/),
        ).toBeInTheDocument();
        // Reading only: from BusyPeople to the app.
        await expect(
            canvas.getByRole('img', { name: 'Claude reads from BusyPeople' }),
        ).toHaveAttribute('data-write', 'false');
        await userEvent.click(canvas.getByRole('button', { name: 'Approve' }));
        await waitFor(() => expect(navigate).toHaveBeenCalled());
        await expect(post).toHaveBeenCalledWith('w1', 'demo', {
            approve: true,
            scopes: ['mcp:read'],
        });
    },
};

/** Inviting people from outside unchecked: reading and writing stay. */
export const ApprovesWithoutInviting: Story = {
    decorators: [withRequest(oauthMockRequest())],
    play: async ({ canvas }) => {
        await userEvent.click(
            await canvas.findByRole('checkbox', {
                name: /Invite people from outside/,
            }),
        );
        await expect(
            canvas.getByText(/what you left unchecked/),
        ).toBeInTheDocument();
        await userEvent.click(canvas.getByRole('button', { name: 'Approve' }));
        await waitFor(() => expect(navigate).toHaveBeenCalled());
        await expect(post).toHaveBeenCalledWith('w1', 'demo', {
            approve: true,
            scopes: ['mcp:read', 'mcp:write'],
        });
    },
};

/**
 * Inviting needs writing: unchecking writing unchecks and disables it,
 * checking writing again gives it back as it was.
 */
export const InvitingNeedsWriting: Story = {
    decorators: [withRequest(oauthMockRequest())],
    play: async ({ canvas }) => {
        const write = await canvas.findByRole('checkbox', {
            name: /Also create and update tasks/,
        });
        const invite = canvas.getByRole('checkbox', {
            name: /Invite people from outside/,
        });
        await userEvent.click(write);
        await expect(invite).not.toBeChecked();
        await expect(invite).toBeDisabled();
        await userEvent.click(write);
        await expect(invite).toBeChecked();
        await expect(invite).toBeEnabled();

        // Refused on its own: still refused once writing is back.
        await userEvent.click(invite);
        await userEvent.click(write);
        await userEvent.click(write);
        await expect(invite).not.toBeChecked();
        await expect(invite).toBeEnabled();
    },
};

/** Deny tells the app no, and goes back to it too. */
export const Denies: Story = {
    decorators: [withRequest(oauthMockRequest())],
    play: async ({ canvas }) => {
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Deny' }),
        );
        await waitFor(() => expect(navigate).toHaveBeenCalled());
        await expect(post).toHaveBeenCalledWith('w1', 'demo', {
            approve: false,
        });
    },
};

/** An app asking to read only: the base scope alone, nothing to choose. */
export const ReadOnlyRequest: Story = {
    decorators: [withRequest(oauthMockRequest({ scopes: ['mcp:read'] }))],
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByRole('button', { name: 'Approve' }),
        ).toBeInTheDocument();
        const boxes = canvas.getAllByRole('checkbox');
        await expect(boxes).toHaveLength(1);
        await expect(boxes[0]).toBeDisabled();
        await expect(canvas.queryByText(/Create and change/)).toBeNull();
    },
};

/** An app with its own scheme: sends back to the scheme (`cursor`). */
export const OwnScheme: Story = {
    decorators: [
        withRequest(
            oauthMockRequest({
                client: {
                    logo_uri: null,
                    name: 'Cursor',
                    uri: 'https://cursor.com',
                },
                redirect_host: 'cursor',
            }),
        ),
    ],
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByText('It will send you back to cursor.'),
        ).toBeInTheDocument();
    },
};

/**
 * Another resource, unknown here: its raw name, its scopes as they are
 * (the first one kept), approved as chosen.
 */
export const UnknownResource: Story = {
    decorators: [
        withRequest(
            oauthMockRequest({
                resource: 'files',
                scopes: ['files:list', 'files:get', 'files:put'],
            }),
        ),
    ],
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByText('It asks to reach: files.'),
        ).toBeInTheDocument();
        await expect(
            canvas.getByRole('checkbox', { name: 'files:list' }),
        ).toBeDisabled();
        await userEvent.click(
            canvas.getByRole('checkbox', { name: 'files:get' }),
        );
        await userEvent.click(canvas.getByRole('button', { name: 'Approve' }));
        await waitFor(() => expect(navigate).toHaveBeenCalled());
        await expect(post).toHaveBeenCalledWith('w1', 'demo', {
            approve: true,
            scopes: ['files:list', 'files:put'],
        });
    },
};

/** Scopes the server refuses (400): its message, on them; try again. */
export const ScopesRefused: Story = {
    decorators: [withRequest(oauthMockRequest())],
    play: async ({ canvas }) => {
        post.mockRejectedValueOnce(
            Object.assign(new Error('status 400'), {
                response: {
                    data: {
                        fields: {
                            scopes: [
                                'among the requested scopes, with the base scope (mcp:read for MCP)',
                            ],
                        },
                        message: 'invalid request',
                        type: 'InvalidRequest',
                    },
                    status: 400,
                },
            }),
        );
        const approve = await canvas.findByRole('button', { name: 'Approve' });
        await userEvent.click(approve);
        await expect(
            await canvas.findByText(/among the requested scopes/),
        ).toBeInTheDocument();
        await waitFor(() => expect(approve).toBeEnabled());
        await expect(navigate).not.toHaveBeenCalled();
    },
};

/** The plan leaves MCP out: why, and only Cancel. */
export const UnavailablePlan: Story = {
    decorators: [
        withRequest(
            oauthMockRequest({ available: false, unavailable_reason: 'plan' }),
        ),
    ],
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByText(/plan doesn’t include AI assistants/),
        ).toBeInTheDocument();
        await expect(
            canvas.queryByRole('button', { name: 'Approve' }),
        ).toBeNull();
        await userEvent.click(canvas.getByRole('button', { name: 'Cancel' }));
        await waitFor(() =>
            expect(post).toHaveBeenCalledWith('w1', 'demo', { approve: false }),
        );
    },
};

/** Turned off, for a member: ask an admin. */
export const DisabledMember: Story = {
    decorators: [
        withRequest(
            oauthMockRequest({
                available: false,
                unavailable_reason: 'disabled',
            }),
        ),
    ],
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByText(/Ask a workspace admin to enable them/),
        ).toBeInTheDocument();
        await expect(
            canvas.queryByRole('link', { name: 'Open the setting' }),
        ).toBeNull();
    },
};

/** Turned off, for an admin: a link to the setting. */
export const DisabledAdmin: Story = {
    args: {
        admin: true,
        settingsLink: <a href="/workspace/settings">Open the setting</a>,
    },
    decorators: [
        withRequest(
            oauthMockRequest({
                available: false,
                unavailable_reason: 'disabled',
            }),
        ),
    ],
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByText(/Turn them on in the workspace settings/),
        ).toBeInTheDocument();
        await expect(
            canvas.getByRole('link', { name: 'Open the setting' }),
        ).toBeInTheDocument();
    },
};

/** Unknown or older than 10 minutes. */
export const Expired: Story = {
    decorators: [withRequest(serviceError(404, 'NotFound'))],
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByText('This link has expired'),
        ).toBeInTheDocument();
    },
};

/** No `?request=` at all: expired too, nothing asked. */
export const NoRequest: Story = {
    args: { requestId: null },
    decorators: [withRequest(oauthMockRequest())],
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByText('This link has expired'),
        ).toBeInTheDocument();
        await expect(get).not.toHaveBeenCalled();
    },
};

/** Opened on another workspace than the request's. */
export const OtherWorkspace: Story = {
    decorators: [withRequest(serviceError(403, 'Forbidden'))],
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByText('Wrong workspace'),
        ).toBeInTheDocument();
    },
};

/** Answered in another tab meanwhile. */
export const AlreadyAnswered: Story = {
    decorators: [withRequest(oauthMockRequest())],
    play: async ({ canvas }) => {
        post.mockRejectedValue(serviceError(409, 'Conflict'));
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Approve' }),
        );
        await expect(
            await canvas.findByText('Already answered'),
        ).toBeInTheDocument();
        await expect(navigate).not.toHaveBeenCalled();
    },
};

/** A failure says so, and lets the user try again. */
export const RetriesAfterFailure: Story = {
    decorators: [withRequest(oauthMockRequest())],
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        post.mockRejectedValueOnce(serviceError(500, 'Server'));
        const approve = await canvas.findByRole('button', { name: 'Approve' });
        await userEvent.click(approve);
        await expect(
            await canvas.findByText('An error occurred, please try again.'),
        ).toBeInTheDocument();
        await waitFor(() => expect(approve).toBeEnabled());
        await userEvent.click(approve);
        await waitFor(() => expect(navigate).toHaveBeenCalled());
        await expect(post).toHaveBeenCalledTimes(2);
    },
};

/** The app's logo, as the API serves it: shown. */
export const ShowsLogo: Story = {
    decorators: [
        withRequest(
            oauthMockRequest({
                client: {
                    logo_uri: oauthMockLogo('C', '#d97757'),
                    name: 'Claude',
                },
            }),
        ),
    ],
    play: async ({ canvasElement }) => {
        await waitFor(() =>
            expect(
                canvasElement.querySelector('[data-slot="avatar"] img'),
            ).toHaveAttribute('src', expect.stringMatching(/^data:image\//)),
        );
    },
};

/**
 * A logo on the app's own host (the URL it registered): never loaded (the
 * policy would block it, and its host would learn who looks), the initial
 * instead.
 */
export const DropsThirdPartyLogo: Story = {
    decorators: [
        withRequest(
            oauthMockRequest({
                client: {
                    logo_uri: 'https://chatgpt.example/logo.png',
                    name: 'ChatGPT',
                },
            }),
        ),
    ],
    play: async ({ canvas, canvasElement }) => {
        await expect(
            await canvas.findByText('ChatGPT wants to access Acme as you'),
        ).toBeInTheDocument();
        await expect(canvasElement.querySelector('img')).toBeNull();
        await expect(
            canvasElement.querySelector('[data-slot="avatar-fallback"]'),
        ).toHaveTextContent('C');
    },
};
