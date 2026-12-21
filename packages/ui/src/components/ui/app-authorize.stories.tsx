import * as React from 'react';

import { mfaRefusal } from '@busypeople/lib/mocks/mfa';
import type { SessionsApi, UsersApi } from '@busypeople/server/client/api';
import {
    AppAuthorize,
    OUT_OF_BAND_REDIRECT,
} from '@busypeople/ui/components/app-authorize';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import AuthContext, { type User } from '@busypeople/ui/hooks/auth/context';
import authDefault from '@busypeople/ui/hooks/auth/default';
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
const post = fn();
const reauthPost = fn();
const mfaGet = fn();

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
            sessions: {
                sessionsAppPost: post,
                sessionsReauthPost: reauthPost,
            } as unknown as SessionsApi,
            users: { usersMeMfaGet: mfaGet } as unknown as UsersApi,
        }}
    >
        <AuthContext.Provider
            value={{
                ...authDefault,
                ready: true,
                signedIn: true,
                user: { password: true } as User,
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
        </AuthContext.Provider>
    </APIContext.Provider>
);

const meta: Meta<typeof AppAuthorize> = {
    args: { navigate, request },
    beforeEach: () => {
        navigate.mockReset();
        post.mockReset();
        reauthPost.mockReset();
        reauthPost.mockResolvedValue({ data: {} });
        mfaGet.mockReset();
        mfaGet.mockResolvedValue({
            data: {
                enabled: true,
                factors: [],
                kinds: ['totp', 'webauthn'],
                recovery_codes_left: 0,
                trusted_browsers: [],
            },
        });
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

/** Out of band (a command line app over SSH): its code, for the user. */
const OUT_OF_BAND = { ...request, redirect: OUT_OF_BAND_REDIRECT };
const CODE = '7kq4m2xh9tbd';

/** The clipboard, stubbed: what was written. */
const writeText = fn(() => Promise.resolve());

/** Stubs the clipboard for a story; gives the browser's back after. */
function stubClipboard() {
    writeText.mockClear();
    const clipboard = Object.getOwnPropertyDescriptor(
        Navigator.prototype,
        'clipboard',
    );
    Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText },
    });
    return () => {
        delete (navigator as { clipboard?: unknown }).clipboard;
        if (clipboard) {
            Object.defineProperty(Navigator.prototype, 'clipboard', {
                ...clipboard,
            });
        }
    };
}

/** The server's answer out of band: a code, no redirect. */
const outOfBandAnswer = (expiresInMs: number) => ({
    data: {
        code: CODE,
        expires: new Date(Date.now() + expiresInMs).toISOString(),
    },
});

/**
 * Out of band: still a click first (asked once), then the code shows,
 * grouped for reading, copied whole, with how long it works; nothing
 * navigates.
 */
export const OutOfBand: Story = {
    args: { request: OUT_OF_BAND },
    beforeEach: stubClipboard,
    play: async ({ canvas }) => {
        post.mockResolvedValue(outOfBandAnswer(10 * 60_000));
        await expect(
            canvas.queryByText('7KQ4-M2XH-9TBD'),
        ).not.toBeInTheDocument();
        await userEvent.dblClick(
            canvas.getByRole('button', { name: 'Show the code' }),
        );
        await expect(
            await canvas.findByText('7KQ4-M2XH-9TBD'),
        ).toBeInTheDocument();
        await expect(post).toHaveBeenCalledTimes(1);
        await expect(post).toHaveBeenCalledWith({
            code_challenge: request.challenge,
            code_challenge_method: 'S256',
            redirect_uri: OUT_OF_BAND_REDIRECT,
            state: request.state,
        });
        await expect(
            canvas.getByText(
                'Type it in the terminal where you ran the command.',
            ),
        ).toBeInTheDocument();
        await expect(
            canvas.getByText(/^Expires in \d+:\d\d$/),
        ).toHaveTextContent(/^Expires in (9:5\d|10:00)$/);
        await userEvent.click(canvas.getByRole('button', { name: 'Copy' }));
        await waitFor(() =>
            expect(writeText).toHaveBeenCalledWith('7KQ4M2XH9TBD'),
        );
        await expect(navigate).not.toHaveBeenCalled();
    },
};

/** Its code expires while shown: gone, and how to start again. */
export const OutOfBandExpired: Story = {
    args: { request: OUT_OF_BAND },
    play: async ({ canvas }) => {
        post.mockResolvedValue(outOfBandAnswer(1_500));
        await userEvent.click(
            canvas.getByRole('button', { name: 'Show the code' }),
        );
        await expect(
            await canvas.findByText('7KQ4-M2XH-9TBD'),
        ).toBeInTheDocument();
        await expect(
            await canvas.findByText(
                'This code has expired',
                {},
                { timeout: 4_000 },
            ),
        ).toBeInTheDocument();
        await expect(
            canvas.getByText('Start signing in again from the command line.'),
        ).toBeInTheDocument();
        await expect(canvas.queryByText('7KQ4-M2XH-9TBD')).toBeNull();
    },
};

/** An answer without redirect: the code shows, nothing navigates. */
export const NoRedirectAnswered: Story = {
    play: async ({ canvas }) => {
        post.mockResolvedValue(outOfBandAnswer(2 * 60_000));
        await userEvent.click(
            canvas.getByRole('button', { name: 'Open BusyPeople' }),
        );
        await expect(
            await canvas.findByText('7KQ4-M2XH-9TBD'),
        ).toBeInTheDocument();
        await expect(navigate).not.toHaveBeenCalled();
    },
};

/** The admin host: no workspace, the instance administration instead. */
const onAdminHost = (Story: React.ComponentType) => (
    <WorkspaceContext.Provider value={{ ready: true }}>
        <Story />
    </WorkspaceContext.Provider>
);

/** An instance admin on the admin host: signed in there, opened. */
export const AdminHost: Story = {
    decorators: [onAdminHost],
    play: async ({ canvas }) => {
        await expect(
            canvas.getByText(
                'The app will be signed in to the instance administration, as you.',
            ),
        ).toBeInTheDocument();
        await expect(canvas.queryByText(/this workspace/)).toBeNull();
        await userEvent.click(
            canvas.getByRole('button', { name: 'Open BusyPeople' }),
        );
        await waitFor(() => expect(navigate).toHaveBeenCalledWith(REDIRECT));
    },
};

/** Someone else on the admin host: the server refuses, the page says why. */
export const NotInstanceAdmin: Story = {
    decorators: [onAdminHost],
    play: async ({ canvas }) => {
        post.mockRejectedValue(serviceError(403, 'NotInstanceAdmin'));
        await userEvent.click(
            canvas.getByRole('button', { name: 'Open BusyPeople' }),
        );
        await expect(
            await canvas.findByText(
                'Only instance administrators can sign an app in from here. Open it from a workspace instead.',
            ),
        ).toBeInTheDocument();
        await expect(canvas.queryByRole('alert')).toBeNull();
        await expect(navigate).not.toHaveBeenCalled();
    },
};

/** The app asks the user to confirm it is them, for its session. */
const REAUTH = { ...request, intent: 'reauth' };

/**
 * Confirming it is them, recently signed in here: said what for, then
 * the click hands it to the app, asked once, with its intent.
 */
export const Reauth: Story = {
    args: { request: REAUTH },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByText('Confirm it’s you for the BusyPeople app'),
        ).toBeInTheDocument();
        await expect(post).not.toHaveBeenCalled();
        await userEvent.dblClick(
            canvas.getByRole('button', { name: 'Open BusyPeople' }),
        );
        await waitFor(() => expect(navigate).toHaveBeenCalledWith(REDIRECT));
        await expect(post).toHaveBeenCalledTimes(1);
        await expect(post).toHaveBeenCalledWith({
            code_challenge: request.challenge,
            code_challenge_method: 'S256',
            intent: 'reauth',
            redirect_uri: request.redirect,
            state: request.state,
        });
        await expect(reauthPost).not.toHaveBeenCalled();
    },
};

/**
 * Not confirmed recently in this browser: its own dialog first (here, the
 * password), then asked again, and handed to the app.
 */
export const ReauthNotRecent: Story = {
    args: { request: REAUTH },
    play: async ({ canvas, canvasElement }) => {
        post.mockRejectedValueOnce(mfaRefusal('RecentAuthRequired', 403));
        await userEvent.click(
            canvas.getByRole('button', { name: 'Open BusyPeople' }),
        );
        const body = within(canvasElement.ownerDocument.body);
        const dialog = within(
            await body.findByRole('dialog', { name: 'Confirm it is you' }),
        );
        await userEvent.type(
            await dialog.findByLabelText(/Password/),
            'correct horse',
        );
        await userEvent.click(dialog.getByRole('button', { name: 'Confirm' }));
        await waitFor(() => expect(navigate).toHaveBeenCalledWith(REDIRECT));
        await expect(reauthPost).toHaveBeenCalledWith({
            password: 'correct horse',
        });
        await expect(post).toHaveBeenCalledTimes(2);
        await expect(post).toHaveBeenLastCalledWith(
            expect.objectContaining({ intent: 'reauth' }),
        );
    },
};

/** Not confirmed, and the user gives up: nothing opens, they can retry. */
export const ReauthCancelled: Story = {
    args: { request: REAUTH },
    play: async ({ canvas, canvasElement }) => {
        post.mockRejectedValueOnce(mfaRefusal('RecentAuthRequired', 403));
        const open = canvas.getByRole('button', { name: 'Open BusyPeople' });
        await userEvent.click(open);
        const body = within(canvasElement.ownerDocument.body);
        await body.findByRole('dialog', { name: 'Confirm it is you' });
        await userEvent.keyboard('{Escape}');
        await waitFor(() =>
            expect(
                body.queryByRole('dialog', { name: 'Confirm it is you' }),
            ).not.toBeInTheDocument(),
        );
        await expect(navigate).not.toHaveBeenCalled();
        await expect(canvas.queryByRole('alert')).toBeNull();
        await waitFor(() => expect(open).toBeEnabled());
        await userEvent.click(open);
        await waitFor(() => expect(navigate).toHaveBeenCalledWith(REDIRECT));
    },
};

/** An intent the page doesn't know: the link isn't valid. */
export const UnknownIntent: Story = {
    args: { request: { ...request, intent: 'other' } },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByText('This link isn’t valid'),
        ).toBeInTheDocument();
        await expect(canvas.queryByRole('button')).not.toBeInTheDocument();
    },
};
