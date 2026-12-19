import * as React from 'react';

import type { SessionsApi } from '@busypeople/server/client/api';
import { AppAuthorize } from '@busypeople/ui/components/app-authorize';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor } from 'storybook/test';

/** A service error, as the API client throws it. */
const serviceError = (status: number, type: string) =>
    Object.assign(new Error(`status ${status}`), {
        response: { data: { message: '', type }, status },
    });

const navigate = fn();
const post = fn();

const REDIRECT = 'http://127.0.0.1:49152/callback?code=c0de&state=st4te';

const request = {
    challenge: 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
    method: 'S256',
    redirect: 'http://127.0.0.1:49152/callback',
    state: 'st4te',
};

const withAPI = (Story: React.ComponentType) => (
    <APIContext.Provider
        value={{
            ...apiDefault,
            ready: true,
            sessions: { sessionsAppPost: post } as unknown as SessionsApi,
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

const meta: Meta<typeof AppAuthorize> = {
    args: { navigate, request },
    beforeEach: () => {
        navigate.mockReset();
        post.mockReset();
        post.mockResolvedValue({
            data: { code: 'c0de', expires: '', redirect: REDIRECT },
        });
    },
    component: AppAuthorize,
    decorators: [withAPI],
    title: 'UI/AppAuthorize',
};

export default meta;
type Story = StoryObj<typeof AppAuthorize>;

/**
 * The user chooses to open the app: the code is asked once (a second click
 * sends nothing), then the browser hands it to the app, and can do it again.
 */
export const Opens: Story = {
    play: async ({ canvas }) => {
        await expect(
            canvas.getByText('The app will be signed in to Acme, as you.'),
        ).toBeInTheDocument();
        await userEvent.dblClick(
            canvas.getByRole('button', { name: 'Open BusyPeople' }),
        );
        await waitFor(() => expect(navigate).toHaveBeenCalledWith(REDIRECT));
        await expect(post).toHaveBeenCalledTimes(1);
        await expect(post).toHaveBeenCalledWith({
            code_challenge: request.challenge,
            code_challenge_method: 'S256',
            redirect_uri: request.redirect,
            state: request.state,
        });
        await userEvent.click(
            await canvas.findByRole('button', {
                name: 'Open BusyPeople again',
            }),
        );
        await expect(navigate).toHaveBeenCalledTimes(2);
    },
};

/** An address without the app's challenge: nothing to open. */
export const IncompleteLink: Story = {
    args: { request: { ...request, challenge: null } },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByText('This link isn’t valid'),
        ).toBeInTheDocument();
        await expect(canvas.queryByRole('button')).not.toBeInTheDocument();
    },
};

/** A redirect the server refuses (not the app's): the link isn't valid. */
export const RefusedRedirect: Story = {
    args: { request: { ...request, redirect: 'https://evil.example/' } },
    play: async ({ canvas }) => {
        post.mockRejectedValue(serviceError(422, 'InvalidRequest'));
        await userEvent.click(
            canvas.getByRole('button', { name: 'Open BusyPeople' }),
        );
        await expect(
            await canvas.findByText('This link isn’t valid'),
        ).toBeInTheDocument();
        await expect(navigate).not.toHaveBeenCalled();
    },
};

/** Any other failure: say so, and let them try again. */
export const Fails: Story = {
    play: async ({ canvas }) => {
        post.mockRejectedValueOnce(serviceError(500, 'Server'));
        const open = canvas.getByRole('button', { name: 'Open BusyPeople' });
        await userEvent.click(open);
        await expect(await canvas.findByRole('alert')).toHaveTextContent(
            'An error occurred, please try again.',
        );
        await userEvent.click(open);
        await waitFor(() => expect(navigate).toHaveBeenCalledWith(REDIRECT));
    },
};
