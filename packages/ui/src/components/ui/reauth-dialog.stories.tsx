import * as React from 'react';

import { stubCredentials } from '@busypeople/lib/mocks/mfa';
import type { SessionsApi, UsersApi } from '@busypeople/server/client/api';
import { ReauthDialog } from '@busypeople/ui/components/reauth-dialog';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import AuthContext, { type User } from '@busypeople/ui/hooks/auth/context';
import authDefault from '@busypeople/ui/hooks/auth/default';
import TransportContext, {
    type ISessionSource,
} from '@busypeople/ui/hooks/transport/context';
import WorkspaceContext, {
    type Workspace,
    type WorkspaceSignIn,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

const users = { usersMeIdentitiesGet: fn(), usersMeMfaGet: fn() };
const sessions = { sessionsReauthOptionsPost: fn(), sessionsReauthPost: fn() };
const reauth = fn();
const onConfirmed = fn();
const onOpenChange = fn();

/** The desktop's session: confirmed in the system browser. */
const source: ISessionSource = {
    current: () => Promise.resolve(null),
    expire: () => undefined,
    reauth,
    refresh: () => Promise.resolve(),
    signIn: () => Promise.resolve(),
    signOut: () => Promise.resolve(),
    subscribe: () => () => undefined,
};

/** The workspace offers Google, linked to the user's account. */
const signIn: WorkspaceSignIn = {
    connections: [],
    password: true,
    providers: [
        {
            id: 'google',
            name: 'Google',
            start_url: 'https://api.example.com/auth/google/start?workspace=w1',
        },
    ],
};

const answer = (data: unknown) => Promise.resolve({ data, status: 200 });

/** The user's second factors, by kind. */
const factors = (...kinds: string[]) =>
    answer({
        enabled: true,
        factors: kinds.map((kind, i) => ({
            created: '2026-11-02T10:00:00Z',
            id: `f${i}`,
            kind,
            last_used: null,
            name: kind,
        })),
        kinds: ['totp', 'webauthn'],
        recovery_codes_left: 8,
        trusted_browsers: [],
    });

/** Signed in as a user with a password (`true`) or without. */
const withUser = (password: boolean) =>
    function WithUser(Story: React.ComponentType) {
        return (
            <AuthContext.Provider
                value={{
                    ...authDefault,
                    ready: true,
                    signedIn: true,
                    user: { password } as User,
                }}
            >
                <Story />
            </AuthContext.Provider>
        );
    };

/** In the desktop app: its session source confirms in the browser. */
const inApp = (Story: React.ComponentType) => (
    <TransportContext.Provider value={{ authInBrowser: true, session: source }}>
        <Story />
    </TransportContext.Provider>
);

const meta: Meta<typeof ReauthDialog> = {
    args: { onConfirmed, onOpenChange, open: true },
    beforeEach: () => {
        for (const mock of [
            ...Object.values(users),
            ...Object.values(sessions),
            reauth,
            onConfirmed,
            onOpenChange,
        ]) {
            mock.mockReset();
        }
        users.usersMeMfaGet.mockImplementation(() =>
            factors('totp', 'webauthn'),
        );
        users.usersMeIdentitiesGet.mockImplementation(() =>
            answer({
                list: [
                    {
                        connection: null,
                        created: '2026-11-02T10:00:00Z',
                        email: 'jo@gmail.com',
                        id: 'i1',
                        last_used: null,
                        name: 'Google',
                        provider: 'google',
                        removable: true,
                    },
                ],
            }),
        );
        sessions.sessionsReauthPost.mockImplementation(() => answer({}));
        reauth.mockResolvedValue(undefined);
        // A page that could run the ceremony: it is left out all the same.
        return stubCredentials({ create: fn(), get: fn() });
    },
    component: ReauthDialog,
    decorators: [
        withUser(true),
        (Story) => (
            <APIContext.Provider
                value={{
                    ...apiDefault,
                    ready: true,
                    sessions: sessions as unknown as SessionsApi,
                    users: users as unknown as UsersApi,
                }}
            >
                <WorkspaceContext.Provider
                    value={{
                        ready: true,
                        signIn,
                        workspace: { id: 'w1', name: 'Acme' } as Workspace,
                    }}
                >
                    <Story />
                </WorkspaceContext.Provider>
            </APIContext.Provider>
        ),
    ],
    title: 'UI/ReauthDialog',
};

export default meta;
type Story = StoryObj<typeof ReauthDialog>;

/**
 * In a browser: the security key first, then the linked provider; nothing
 * about the system browser.
 */
export const InABrowser: Story = {
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const dialog = within(
            await body.findByRole('dialog', { name: 'Confirm it is you' }),
        );
        await expect(
            await dialog.findByRole('button', {
                name: 'Use your security key',
            }),
        ).toBeInTheDocument();
        await expect(
            await dialog.findByRole('button', { name: 'Confirm with Google' }),
        ).toBeInTheDocument();
        await expect(
            dialog.queryByRole('button', { name: 'Confirm in your browser' }),
        ).not.toBeInTheDocument();
    },
};

/**
 * In the app: the browser first; no security key or provider, which can't
 * work there; the authenticator app, then the password, kept.
 */
export const InTheApp: Story = {
    decorators: [inApp],
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const dialog = within(
            await body.findByRole('dialog', { name: 'Confirm it is you' }),
        );
        const buttons = await dialog.findAllByRole('button');
        await expect(buttons[0]).toHaveAccessibleName(
            'Confirm in your browser',
        );
        await expect(
            await dialog.findByRole('textbox', {
                name: /Authentication code/,
            }),
        ).toBeInTheDocument();
        await expect(
            dialog.getByRole('button', { name: 'Use your password instead' }),
        ).toBeInTheDocument();
        await expect(
            dialog.queryByRole('button', { name: 'Use your security key' }),
        ).not.toBeInTheDocument();
        await expect(
            dialog.queryByRole('button', {
                name: 'Use your security key instead',
            }),
        ).not.toBeInTheDocument();
        await expect(
            dialog.queryByRole('button', { name: 'Confirm with Google' }),
        ).not.toBeInTheDocument();
        await expect(users.usersMeIdentitiesGet).not.toHaveBeenCalled();
    },
};

/** Confirmed in the browser: the dialog closes as confirmed. */
export const ConfirmsInTheBrowser: Story = {
    decorators: [inApp],
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const dialog = within(
            await body.findByRole('dialog', { name: 'Confirm it is you' }),
        );
        await userEvent.click(
            dialog.getByRole('button', { name: 'Confirm in your browser' }),
        );
        await waitFor(() => expect(onConfirmed).toHaveBeenCalledTimes(1));
        await expect(reauth).toHaveBeenCalledTimes(1);
        await expect(onOpenChange).toHaveBeenCalledWith(false);
    },
};

/** Given up in the browser: said, and the other ways stay. */
export const GivenUpInTheBrowser: Story = {
    decorators: [inApp],
    play: async ({ canvasElement }) => {
        reauth.mockRejectedValue(new Error('cancelled'));
        const body = within(canvasElement.ownerDocument.body);
        const dialog = within(
            await body.findByRole('dialog', { name: 'Confirm it is you' }),
        );
        await userEvent.click(
            dialog.getByRole('button', { name: 'Confirm in your browser' }),
        );
        await expect(
            await dialog.findByText(
                'It could not be confirmed in your browser. Try again.',
            ),
        ).toBeInTheDocument();
        await expect(onConfirmed).not.toHaveBeenCalled();
        await expect(
            dialog.getByRole('button', { name: 'Confirm in your browser' }),
        ).toBeEnabled();
    },
};

/** The password, in the app as in a browser. */
export const PasswordInTheApp: Story = {
    beforeEach: () => {
        users.usersMeMfaGet.mockImplementation(() => factors('webauthn'));
    },
    decorators: [inApp],
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const dialog = within(
            await body.findByRole('dialog', { name: 'Confirm it is you' }),
        );
        await userEvent.type(
            await dialog.findByLabelText(/Password/),
            'correct horse',
        );
        await userEvent.click(dialog.getByRole('button', { name: 'Confirm' }));
        await waitFor(() =>
            expect(sessions.sessionsReauthPost).toHaveBeenCalledWith({
                password: 'correct horse',
            }),
        );
        await waitFor(() => expect(onConfirmed).toHaveBeenCalledTimes(1));
    },
};

/**
 * In the app, a user with only a security key and a linked provider, no
 * password: the browser is the only way, never "no way here".
 */
export const OnlyKeysInTheApp: Story = {
    beforeEach: () => {
        users.usersMeMfaGet.mockImplementation(() => factors('webauthn'));
    },
    decorators: [inApp, withUser(false)],
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const dialog = within(
            await body.findByRole('dialog', { name: 'Confirm it is you' }),
        );
        await waitFor(() => expect(users.usersMeMfaGet).toHaveBeenCalled());
        await expect(
            dialog.getByRole('button', { name: 'Confirm in your browser' }),
        ).toBeInTheDocument();
        await expect(dialog.queryByRole('textbox')).not.toBeInTheDocument();
        await expect(
            dialog.queryByText(/There is no way to confirm it is you here/),
        ).not.toBeInTheDocument();
        await expect(dialog.getAllByRole('button')).toHaveLength(2);
    },
};
