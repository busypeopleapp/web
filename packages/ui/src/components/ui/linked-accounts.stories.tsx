import { mfaRefusal } from '@busypeople/lib/mocks/mfa';
import type {
    AuthApi,
    IdentitiesIdentityOutput,
    SessionsApi,
    UsersApi,
} from '@busypeople/server/client/api';
import { LinkedAccounts } from '@busypeople/ui/components/linked-accounts';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import AuthContext, { type Session } from '@busypeople/ui/hooks/auth/context';
import authDefault from '@busypeople/ui/hooks/auth/default';
import TransportContext from '@busypeople/ui/hooks/transport/context';
import WorkspaceContext, {
    type Workspace,
    type WorkspaceSignIn,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

const users = {
    usersMeIdentitiesGet: fn(),
    usersMeIdentitiesIdentityIdDelete: fn(),
    usersMeMfaGet: fn(),
};
const auth = { authProviderLinkPost: fn(), authSsoConnectionLinkPost: fn() };
const sessions = { sessionsReauthPost: fn() };

const google: IdentitiesIdentityOutput = {
    connection: null,
    created: '2026-11-02T10:00:00Z',
    email: 'jo@gmail.com',
    id: 'i1',
    last_used: '2026-12-01T10:00:00Z',
    name: 'Google',
    provider: 'google',
    removable: true,
};

/** An identity linked at the workspace's identity provider. */
const sso: IdentitiesIdentityOutput = {
    connection: { id: 'c1', name: 'Acme SSO', workspace: 'w1' },
    created: '2026-11-03T10:00:00Z',
    email: 'jo@acme.com',
    id: 'i2',
    last_used: null,
    name: 'Acme SSO',
    provider: 'oidc',
    removable: true,
};

const signIn: WorkspaceSignIn = {
    connections: [
        {
            id: 'c1',
            kind: 'oidc',
            name: 'Acme SSO',
            start_url: 'https://api.example.com/auth/sso/c1/start',
        },
        {
            id: 'c2',
            kind: 'saml',
            name: 'Acme ADFS',
            start_url: 'https://api.example.com/auth/sso/c2/start',
        },
        // A directory: signed in through the form, never linked.
        { id: 'c3', kind: 'ldap', name: 'Acme AD' },
    ],
    password: true,
    providers: [
        {
            id: 'google',
            name: 'Google',
            start_url: 'https://api.example.com/auth/google/start?workspace=w1',
        },
        {
            id: 'github',
            name: 'GitHub',
            start_url: 'https://api.example.com/auth/github/start?workspace=w1',
        },
    ],
};

const answer = (data: unknown) => Promise.resolve({ data, status: 200 });

const meta: Meta<typeof LinkedAccounts> = {
    args: { returnTo: '/preferences/security' },
    beforeEach: () => {
        for (const mock of [
            ...Object.values(users),
            ...Object.values(auth),
            ...Object.values(sessions),
        ]) {
            mock.mockReset();
        }
        sessions.sessionsReauthPost.mockImplementation(() => answer(null));
        users.usersMeIdentitiesGet.mockImplementation(() =>
            answer({ list: [google] }),
        );
        users.usersMeIdentitiesIdentityIdDelete.mockImplementation(() =>
            answer(null),
        );
        users.usersMeMfaGet.mockImplementation(() =>
            answer({
                enabled: true,
                factors: [],
                kinds: ['totp'],
                recovery_codes_left: 0,
                trusted_browsers: [],
            }),
        );
        // The start URL is a fragment: the story's page stays.
        auth.authProviderLinkPost.mockImplementation(
            (_w: string, provider: string) =>
                answer({ start_url: `#start-${provider}` }),
        );
        auth.authSsoConnectionLinkPost.mockImplementation(
            (_w: string, connection: string) =>
                answer({ start_url: `#start-sso-${connection}` }),
        );
        return () => {
            window.history.replaceState(
                null,
                '',
                window.location.pathname + window.location.search,
            );
        };
    },
    component: LinkedAccounts,
    decorators: [
        (Story) => (
            <APIContext.Provider
                value={{
                    ...apiDefault,
                    auth: auth as unknown as AuthApi,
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
                    <div style={{ maxWidth: 640 }}>
                        <Story />
                    </div>
                </WorkspaceContext.Provider>
            </APIContext.Provider>
        ),
    ],
    title: 'UI/LinkedAccounts',
};

export default meta;
type Story = StoryObj<typeof LinkedAccounts>;

/**
 * The linked accounts, each with its email; a button for each provider of
 * the workspace not linked yet.
 */
export const Default: Story = {
    play: async ({ canvas }) => {
        const list = await canvas.findByRole('list', {
            name: 'Linked accounts',
        });
        await expect(within(list).getByText('Google')).toBeVisible();
        await expect(within(list).getByText(/jo@gmail\.com/)).toBeVisible();
        await expect(
            canvas.getByRole('button', { name: 'Link GitHub' }),
        ).toBeVisible();
        await expect(
            canvas.getByRole('button', { name: 'Link Acme SSO' }),
        ).toBeVisible();
        await expect(
            canvas.queryByRole('button', { name: 'Link Google' }),
        ).toBeNull();
    },
};

/**
 * An account linked at the workspace's identity provider: listed by its
 * name, not offered again.
 */
export const IdentityProviderLinked: Story = {
    beforeEach: () => {
        users.usersMeIdentitiesGet.mockImplementation(() =>
            answer({ list: [google, sso] }),
        );
    },
    play: async ({ canvas }) => {
        const list = await canvas.findByRole('list', {
            name: 'Linked accounts',
        });
        await expect(within(list).getByText('Acme SSO')).toBeVisible();
        await expect(within(list).getByText(/jo@acme\.com/)).toBeVisible();
        await expect(
            canvas.queryByRole('button', { name: 'Link Acme SSO' }),
        ).toBeNull();
    },
};

/**
 * An identity whose identity provider was removed, without an email: named
 * by its provider's kind, no email line.
 */
export const IdentityProviderRemoved: Story = {
    beforeEach: () => {
        users.usersMeIdentitiesGet.mockImplementation(() =>
            answer({
                list: [
                    {
                        ...sso,
                        connection: { id: 'c9', name: '', workspace: 'w1' },
                        email: '',
                        name: '',
                    },
                ],
            }),
        );
    },
    play: async ({ canvas }) => {
        const list = await canvas.findByRole('list', {
            name: 'Linked accounts',
        });
        const name = within(list).getByText('OpenID Connect');
        await expect(name).toBeVisible();
        await expect(name).toHaveTextContent(/^OpenID Connect$/);
    },
};

/** Linking at the workspace's identity provider goes there at once. */
export const LinksAnIdentityProvider: Story = {
    play: async ({ canvas }) => {
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Link Acme SSO' }),
        );
        await waitFor(() =>
            expect(auth.authSsoConnectionLinkPost).toHaveBeenCalledWith(
                'w1',
                'c1',
                { intent: 'link', return: '/preferences/security' },
            ),
        );
        await waitFor(() => expect(window.location.hash).toBe('#start-sso-c1'));
    },
};

/**
 * Signed in with the workspace's identity provider: the user confirms it
 * is them there, even when their linked accounts cannot be read.
 */
export const ConfirmsWithTheIdentityProvider: Story = {
    decorators: [
        (Story) => (
            <AuthContext.Provider
                value={{
                    ...authDefault,
                    ready: true,
                    session: { method: 'oidc:c1' } as Session,
                }}
            >
                <Story />
            </AuthContext.Provider>
        ),
    ],
    play: async ({ canvas, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        auth.authProviderLinkPost.mockRejectedValueOnce(
            mfaRefusal('RecentAuthRequired', 403),
        );
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Link GitHub' }),
        );
        users.usersMeIdentitiesGet.mockRejectedValue(new Error('offline'));
        const reauth = within(
            await body.findByRole('dialog', { name: 'Confirm it is you' }),
        );
        await userEvent.click(
            await reauth.findByRole('button', {
                name: 'Confirm with Acme SSO',
            }),
        );
        await waitFor(() =>
            expect(auth.authSsoConnectionLinkPost).toHaveBeenLastCalledWith(
                'w1',
                'c1',
                expect.objectContaining({ intent: 'reauth' }),
            ),
        );
        await waitFor(() => expect(window.location.hash).toBe('#start-sso-c1'));
    },
};

/** Nothing linked: every provider of the workspace can be. */
export const NoneLinked: Story = {
    beforeEach: () => {
        users.usersMeIdentitiesGet.mockImplementation(() =>
            answer({ list: [] }),
        );
    },
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByText('No account is linked yet.'),
        ).toBeVisible();
        await expect(
            canvas.getByRole('button', { name: 'Link Google' }),
        ).toBeVisible();
        await expect(
            canvas.getByRole('button', { name: 'Link GitHub' }),
        ).toBeVisible();
        await expect(
            canvas.getByRole('button', { name: 'Link Acme SSO' }),
        ).toBeVisible();
    },
};

/** Unlinked once confirmed; the list read again. */
export const Unlinks: Story = {
    play: async ({ canvas, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Unlink' }),
        );
        await userEvent.click(
            await body.findByRole('button', { name: 'Confirm' }),
        );
        await waitFor(() =>
            expect(
                users.usersMeIdentitiesIdentityIdDelete,
            ).toHaveBeenCalledWith('i1'),
        );
        await waitFor(() =>
            expect(users.usersMeIdentitiesGet).toHaveBeenCalledTimes(2),
        );
    },
};

/** The last way to sign in of an account without password: kept. */
export const LastSignInMethod: Story = {
    beforeEach: () => {
        users.usersMeIdentitiesGet.mockImplementation(() =>
            answer({ list: [{ ...google, removable: false }] }),
        );
    },
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByRole('button', { name: 'Unlink' }),
        ).toBeDisabled();
        await expect(
            canvas.getByText(
                'This is the last way to sign in to your account: set a password first.',
            ),
        ).toBeVisible();
    },
};

/** Linking goes to the provider at once, back to the profile after. */
export const Links: Story = {
    play: async ({ canvas }) => {
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Link GitHub' }),
        );
        await waitFor(() =>
            expect(auth.authProviderLinkPost).toHaveBeenCalledWith(
                'w1',
                'github',
                { intent: 'link', return: '/preferences/security' },
            ),
        );
        await waitFor(() => expect(window.location.hash).toBe('#start-github'));
    },
};

/**
 * Not a recent sign-in: the user confirms it is them with a provider
 * linked to their account, which leaves the page too.
 */
export const ConfirmsWithAProvider: Story = {
    play: async ({ canvas, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        auth.authProviderLinkPost.mockRejectedValueOnce(
            mfaRefusal('RecentAuthRequired', 403),
        );
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Link GitHub' }),
        );
        const reauth = within(
            await body.findByRole('dialog', { name: 'Confirm it is you' }),
        );
        // Only the linked providers the workspace offers.
        await userEvent.click(
            await reauth.findByRole('button', { name: 'Confirm with Google' }),
        );
        await expect(
            reauth.queryByRole('button', { name: 'Confirm with GitHub' }),
        ).toBeNull();
        await waitFor(() =>
            expect(auth.authProviderLinkPost).toHaveBeenLastCalledWith(
                'w1',
                'google',
                expect.objectContaining({ intent: 'reauth' }),
            ),
        );
        await waitFor(() => expect(window.location.hash).toBe('#start-google'));
    },
};

/**
 * A SAML identity provider of the workspace: linked by the same route,
 * and listed once linked.
 */
export const LinksASamlProvider: Story = {
    play: async ({ canvas }) => {
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Link Acme ADFS' }),
        );
        await waitFor(() =>
            expect(auth.authSsoConnectionLinkPost).toHaveBeenCalledWith(
                'w1',
                'c2',
                { intent: 'link', return: '/preferences/security' },
            ),
        );
    },
};

/** Linked at the SAML identity provider: not offered again. */
export const SamlLinked: Story = {
    beforeEach: () => {
        users.usersMeIdentitiesGet.mockImplementation(() =>
            answer({
                list: [
                    {
                        ...sso,
                        connection: {
                            id: 'c2',
                            name: 'Acme ADFS',
                            workspace: 'w1',
                        },
                        id: 'i3',
                        name: 'Acme ADFS',
                        provider: 'saml',
                    },
                ],
            }),
        );
    },
    play: async ({ canvas }) => {
        const list = await canvas.findByRole('list', {
            name: 'Linked accounts',
        });
        await expect(within(list).getByText('Acme ADFS')).toBeVisible();
        await expect(
            canvas.queryByRole('button', { name: 'Link Acme ADFS' }),
        ).toBeNull();
        await expect(
            canvas.getByRole('button', { name: 'Link Acme SSO' }),
        ).toBeVisible();
    },
};

/**
 * Linked at the workspace's LDAP directory: listed, to unlink; a
 * directory is never offered to link.
 */
export const DirectoryLinked: Story = {
    beforeEach: () => {
        users.usersMeIdentitiesGet.mockImplementation(() =>
            answer({
                list: [
                    {
                        ...sso,
                        connection: {
                            id: 'c3',
                            name: 'Acme AD',
                            workspace: 'w1',
                        },
                        id: 'i4',
                        name: 'Acme AD',
                        provider: 'ldap:c3',
                    },
                ],
            }),
        );
    },
    play: async ({ canvas }) => {
        const list = await canvas.findByRole('list', {
            name: 'Linked accounts',
        });
        await expect(within(list).getByText('Acme AD')).toBeVisible();
        await expect(
            within(list).getByRole('button', { name: 'Unlink' }),
        ).toBeEnabled();
        await expect(
            canvas.queryByRole('button', { name: 'Link Acme AD' }),
        ).toBeNull();
    },
};

const directorySession = (Story: () => React.ReactElement) => (
    <AuthContext.Provider
        value={{
            ...authDefault,
            ready: true,
            session: { method: 'ldap:c3' } as Session,
        }}
    >
        <Story />
    </AuthContext.Provider>
);

const confirmWithTheDirectory = async (
    canvas: ReturnType<typeof within>,
    body: ReturnType<typeof within>,
) => {
    auth.authProviderLinkPost.mockRejectedValueOnce(
        mfaRefusal('RecentAuthRequired', 403),
    );
    await userEvent.click(
        await canvas.findByRole('button', { name: 'Link GitHub' }),
    );
    const reauth = within(
        await body.findByRole('dialog', { name: 'Confirm it is you' }),
    );
    await userEvent.type(
        await reauth.findByLabelText(/^Your directory password/),
        'secret',
    );
    await userEvent.click(reauth.getByRole('button', { name: 'Confirm' }));
    return reauth;
};

/** Signed in with the LDAP directory: its password confirms it is them. */
export const ConfirmsWithTheDirectoryPassword: Story = {
    decorators: [directorySession],
    play: async ({ canvas, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await confirmWithTheDirectory(canvas, body);
        await waitFor(() =>
            expect(sessions.sessionsReauthPost).toHaveBeenCalledWith({
                password: 'secret',
            }),
        );
    },
};

/** The directory out of reach (503): said in the dialog. */
export const DirectoryUnavailable: Story = {
    decorators: [directorySession],
    play: async ({ canvas, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        sessions.sessionsReauthPost.mockRejectedValueOnce(
            mfaRefusal('DirectoryUnavailable', 503),
        );
        const reauth = await confirmWithTheDirectory(canvas, body);
        await expect(
            await reauth.findByText(
                'Your organization’s directory cannot be reached, try again later.',
            ),
        ).toBeVisible();
    },
};

const openInBrowser = fn();

/**
 * In the desktop app: linking a provider opens the Security page in the
 * browser, and says so; nothing starts here. Back in the window, the list
 * is read again.
 */
export const LinkInTheBrowser: Story = {
    args: { openInBrowser },
    beforeEach: () => openInBrowser.mockReset(),
    decorators: [
        (Story) => (
            <TransportContext.Provider value={{ authInBrowser: true }}>
                <Story />
            </TransportContext.Provider>
        ),
    ],
    play: async ({ canvas }) => {
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Link GitHub' }),
        );
        await expect(openInBrowser).toHaveBeenCalledTimes(1);
        await expect(canvas.getByText('Link it in your browser')).toBeVisible();
        await expect(auth.authProviderLinkPost).not.toHaveBeenCalled();
        await expect(auth.authSsoConnectionLinkPost).not.toHaveBeenCalled();
        await expect(window.location.hash).toBe('');

        const reads = users.usersMeIdentitiesGet.mock.calls.length;
        window.dispatchEvent(new Event('focus'));
        await waitFor(() =>
            expect(
                users.usersMeIdentitiesGet.mock.calls.length,
            ).toBeGreaterThan(reads),
        );
    },
};
