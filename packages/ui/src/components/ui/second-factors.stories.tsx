import {
    credentialError,
    MOCK_CREATION_OPTIONS,
    MOCK_REQUEST_OPTIONS,
    mfaRefusal,
    mockCredential,
    stubCredentials,
} from '@busypeople/lib/mocks/mfa';
import type {
    MfaGetOutput,
    SessionsApi,
    UsersApi,
} from '@busypeople/server/client/api';
import { SecondFactors } from '@busypeople/ui/components/second-factors';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import TransportContext from '@busypeople/ui/hooks/transport/context';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

const users = {
    usersMeMfaFactorIdDelete: fn(),
    usersMeMfaGet: fn(),
    usersMeMfaRecoveryCodesPost: fn(),
    usersMeMfaTotpConfirmPost: fn(),
    usersMeMfaTotpPost: fn(),
    usersMeMfaWebauthnOptionsPost: fn(),
    usersMeMfaWebauthnPost: fn(),
    usersMeTrustedBrowsersBrowserIdDelete: fn(),
};
const sessions = {
    sessionsReauthOptionsPost: fn(),
    sessionsReauthPost: fn(),
};
const create = fn();
const get = fn();

const CODES = ['aaaaa-bbbbb', 'ccccc-ddddd'];

const app = {
    created: '2026-11-02T10:00:00Z',
    id: 'f1',
    kind: 'totp',
    last_used: '2026-12-01T10:00:00Z',
    name: 'Authenticator app',
};
const key = {
    created: '2026-11-20T10:00:00Z',
    id: 'f2',
    kind: 'webauthn',
    last_used: null,
    name: 'YubiKey',
};

function mfa(changes: Partial<MfaGetOutput> = {}): MfaGetOutput {
    return {
        enabled: true,
        factors: [app, key],
        kinds: ['totp', 'webauthn'],
        recovery_codes_left: 8,
        trusted_browsers: [
            {
                created: '2026-12-01T10:00:00Z',
                expires: '2026-12-31T10:00:00Z',
                id: 'b1',
                last_used: '2026-12-09T10:00:00Z',
                user_agent:
                    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
                workspace: 'w2',
            },
        ],
        ...changes,
    };
}

const answer = (data: unknown) => Promise.resolve({ data, status: 200 });

const meta: Meta<typeof SecondFactors> = {
    args: { onEnrolled: fn() },
    beforeEach: () => {
        for (const mock of [
            ...Object.values(users),
            ...Object.values(sessions),
        ]) {
            mock.mockReset();
        }
        users.usersMeMfaGet.mockImplementation(() => answer(mfa()));
        users.usersMeMfaTotpPost.mockImplementation(() =>
            answer({
                ceremony: 'e1',
                expires: '2030-01-01T00:00:00Z',
                secret: 'JBSWY3DPEHPK3PXP',
                uri: 'otpauth://totp/BusyPeople:jo@example.com?secret=JBSWY3DPEHPK3PXP&issuer=BusyPeople',
            }),
        );
        users.usersMeMfaTotpConfirmPost.mockImplementation(() =>
            answer({ factor: app, recovery_codes: null }),
        );
        users.usersMeMfaWebauthnOptionsPost.mockImplementation(() =>
            answer({
                ceremony: 'e2',
                expires: '2030-01-01T00:00:00Z',
                options: MOCK_CREATION_OPTIONS,
            }),
        );
        users.usersMeMfaWebauthnPost.mockImplementation(() =>
            answer({ factor: key, recovery_codes: CODES }),
        );
        users.usersMeMfaFactorIdDelete.mockImplementation(() => answer(null));
        users.usersMeMfaRecoveryCodesPost.mockImplementation(() =>
            answer({ recovery_codes: CODES }),
        );
        users.usersMeTrustedBrowsersBrowserIdDelete.mockImplementation(() =>
            answer(null),
        );
        sessions.sessionsReauthOptionsPost.mockImplementation(() =>
            answer({
                ceremony: 'r1',
                expires: '2030-01-01T00:00:00Z',
                options: MOCK_REQUEST_OPTIONS,
            }),
        );
        sessions.sessionsReauthPost.mockImplementation(() => answer({}));
        create.mockReset();
        create.mockResolvedValue(mockCredential('attestation'));
        get.mockReset();
        get.mockResolvedValue(mockCredential('assertion'));
        return stubCredentials({ create, get });
    },
    component: SecondFactors,
    decorators: [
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
    title: 'UI/SecondFactors',
};

export default meta;
type Story = StoryObj<typeof SecondFactors>;

/**
 * Apps and keys, a key icon each; what can be added; the recovery codes
 * left; a browser trusted in another workspace.
 */
export const Lists: Story = {
    play: async ({ canvas }) => {
        const list = within(
            await canvas.findByRole('list', { name: 'Second factors' }),
        );
        await expect(
            list.getByRole('img', { name: 'Security key' }),
        ).toBeVisible();
        await expect(
            list.getByRole('img', { name: 'Authenticator app' }),
        ).toBeVisible();
        await expect(list.getByText('YubiKey')).toBeVisible();
        await expect(list.getByText(/Never used/)).toBeVisible();
        await expect(
            canvas.getByRole('button', { name: 'Add an authenticator app' }),
        ).toBeVisible();
        await expect(
            canvas.getByRole('button', { name: 'Add a security key' }),
        ).toBeVisible();
        await expect(canvas.getByText('8 recovery codes left')).toBeVisible();
        const browsers = within(
            canvas.getByRole('list', { name: 'Trusted browsers' }),
        );
        await expect(browsers.getByText('Safari on macOS')).toBeVisible();
        await expect(browsers.getByText('Another workspace')).toBeVisible();
    },
};

/** Only keys allowed on the instance: only keys offered. */
export const OnlyKeys: Story = {
    beforeEach: () => {
        users.usersMeMfaGet.mockImplementation(() =>
            answer(mfa({ kinds: ['webauthn'] })),
        );
    },
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByRole('button', { name: 'Add a security key' }),
        ).toBeVisible();
        await expect(
            canvas.queryByRole('button', { name: 'Add an authenticator app' }),
        ).toBeNull();
    },
};

/**
 * The first factor, a key: named, created by the browser, sent in its
 * JSON form; the recovery codes then, once.
 */
export const AddsAKey: Story = {
    beforeEach: () => {
        users.usersMeMfaGet.mockImplementation(() =>
            answer(
                mfa({
                    factors: [],
                    recovery_codes_left: 0,
                    trusted_browsers: [],
                }),
            ),
        );
    },
    play: async ({ args, canvas, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await expect(
            await canvas.findByText('You have no second factor yet.'),
        ).toBeVisible();
        await userEvent.click(
            canvas.getByRole('button', { name: 'Add a security key' }),
        );
        await userEvent.type(
            await body.findByRole('textbox', { name: 'Name (optional)' }),
            'YubiKey',
        );
        await userEvent.click(
            body.getByRole('button', { name: 'Add the key' }),
        );
        await expect(
            await body.findByRole('list', { name: 'Recovery codes' }),
        ).toHaveTextContent('aaaaa-bbbbb');
        await expect(create).toHaveBeenCalledOnce();
        await expect(users.usersMeMfaWebauthnPost).toHaveBeenCalledWith({
            ceremony: 'e2',
            credential: mockCredential('attestation').toJSON(),
            name: 'YubiKey',
        });
        await expect(args.onEnrolled).not.toHaveBeenCalled();
        await userEvent.click(
            body.getByRole('button', { name: 'I saved them' }),
        );
        await waitFor(() => expect(args.onEnrolled).toHaveBeenCalledOnce());
    },
};

/** The browser's dialog closed: back, quietly, nothing sent. */
export const KeyCancelled: Story = {
    play: async ({ canvas, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        create.mockRejectedValue(credentialError('NotAllowedError'));
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Add a security key' }),
        );
        await userEvent.click(
            await body.findByRole('button', { name: 'Add the key' }),
        );
        await waitFor(() => expect(create).toHaveBeenCalledOnce());
        await expect(users.usersMeMfaWebauthnPost).not.toHaveBeenCalled();
        await expect(
            body.getByRole('button', { name: 'Add the key' }),
        ).toBeEnabled();
        await expect(body.queryByText(/could not/)).toBeNull();
    },
};

/** A key the server refuses (already added): said. */
export const KeyRefused: Story = {
    play: async ({ canvas, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        users.usersMeMfaWebauthnPost.mockRejectedValue(
            mfaRefusal('MfaInvalid', 401),
        );
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Add a security key' }),
        );
        await userEvent.click(
            await body.findByRole('button', { name: 'Add the key' }),
        );
        await expect(
            await body.findByText(
                'This security key could not be added: it may be added already.',
            ),
        ).toBeVisible();
    },
};

/**
 * An app: its QR code and key to type, then a code it shows. Not the first
 * factor: no recovery codes, the dialog closes.
 */
export const AddsAnApp: Story = {
    play: async ({ args, canvas, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.click(
            await canvas.findByRole('button', {
                name: 'Add an authenticator app',
            }),
        );
        // Visible once the dialog has opened.
        const qr = await body.findByRole('img', {
            name: 'QR code to add BusyPeople to your app',
        });
        await waitFor(() => expect(qr).toBeVisible());
        await expect(body.getByText('JBSWY3DPEHPK3PXP')).toBeVisible();
        await userEvent.type(
            body.getByRole('textbox', { name: /Code the app shows/ }),
            '123 456',
        );
        await userEvent.click(
            body.getByRole('button', { name: 'Add the app' }),
        );
        await waitFor(() => expect(args.onEnrolled).toHaveBeenCalledOnce());
        await expect(users.usersMeMfaTotpConfirmPost).toHaveBeenCalledWith({
            ceremony: 'e1',
            code: '123456',
            name: undefined,
        });
    },
};

/**
 * Not a recent sign-in: the user confirms it is them with their key, and
 * adding goes on.
 */
export const ConfirmsWithAKeyFirst: Story = {
    play: async ({ canvas, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        users.usersMeMfaWebauthnOptionsPost.mockRejectedValueOnce(
            mfaRefusal('RecentAuthRequired', 403),
        );
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Add a security key' }),
        );
        await userEvent.click(
            await body.findByRole('button', { name: 'Add the key' }),
        );
        const reauth = within(
            await body.findByRole('dialog', { name: 'Confirm it is you' }),
        );
        await userEvent.click(
            await reauth.findByRole('button', {
                name: 'Use your security key',
            }),
        );
        await waitFor(() =>
            expect(sessions.sessionsReauthPost).toHaveBeenCalledWith({
                assertion: mockCredential('assertion').toJSON(),
                ceremony: 'r1',
            }),
        );
        await expect(
            await body.findByRole('list', { name: 'Recovery codes' }),
        ).toBeVisible();
        await expect(users.usersMeMfaWebauthnOptionsPost).toHaveBeenCalledTimes(
            2,
        );
    },
};

/** No key after all (MfaNotSetUp): the password instead. */
export const ConfirmsWithThePassword: Story = {
    play: async ({ canvas, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        sessions.sessionsReauthOptionsPost.mockRejectedValue(
            mfaRefusal('MfaNotSetUp', 422),
        );
        sessions.sessionsReauthPost.mockRejectedValueOnce(
            mfaRefusal('BadAuthentication', 401),
        );
        users.usersMeMfaFactorIdDelete.mockRejectedValueOnce(
            mfaRefusal('RecentAuthRequired', 403),
        );
        const list = within(
            await canvas.findByRole('list', { name: 'Second factors' }),
        );
        await userEvent.click(
            list.getAllByRole('button', { name: 'Remove' })[0],
        );
        await userEvent.click(
            await body.findByRole('button', { name: 'Confirm' }),
        );
        const reauth = within(
            await body.findByRole('dialog', { name: 'Confirm it is you' }),
        );
        await userEvent.click(
            await reauth.findByRole('button', {
                name: 'Use your security key',
            }),
        );
        // No key: the next way, here the app's code; then the password.
        await userEvent.click(
            await reauth.findByRole('button', {
                name: 'Use your password instead',
            }),
        );
        const password = reauth.getByLabelText(/Password/);
        await userEvent.type(password, 'wrong');
        await userEvent.click(reauth.getByRole('button', { name: 'Confirm' }));
        await expect(
            await reauth.findByText('This password is wrong.'),
        ).toBeVisible();
        await userEvent.clear(password);
        await userEvent.type(password, 'right');
        await userEvent.click(reauth.getByRole('button', { name: 'Confirm' }));
        await waitFor(() =>
            expect(users.usersMeMfaFactorIdDelete).toHaveBeenCalledTimes(2),
        );
        await expect(users.usersMeMfaFactorIdDelete).toHaveBeenLastCalledWith(
            'f1',
        );
    },
};

/** A session that must add one first: only the choices to add. */
export const EnrollmentOnly: Story = {
    args: { enrollmentOnly: true },
    beforeEach: () => {
        users.usersMeMfaGet.mockImplementation(() =>
            answer(
                mfa({
                    factors: [],
                    recovery_codes_left: 0,
                    trusted_browsers: [],
                }),
            ),
        );
    },
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByRole('button', { name: 'Add a security key' }),
        ).toBeVisible();
        await expect(
            canvas.getByRole('button', { name: 'Add an authenticator app' }),
        ).toBeVisible();
        await expect(canvas.queryByText('Recovery codes')).toBeNull();
        await expect(canvas.queryByRole('list')).toBeNull();
    },
};

/** Second factors turned off on the instance. */
export const TurnedOff: Story = {
    beforeEach: () => {
        users.usersMeMfaGet.mockImplementation(() =>
            answer(mfa({ enabled: false, factors: [], kinds: [] })),
        );
    },
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByText(
                'Second factors are turned off on this instance.',
            ),
        ).toBeVisible();
        await expect(canvas.queryByRole('button')).toBeNull();
    },
};

/**
 * No second factor yet (no recovery code, no trusted browser): said, with
 * what can be added; no recovery codes nor browsers.
 */
export const NoFactorYet: Story = {
    beforeEach: () => {
        users.usersMeMfaGet.mockImplementation(() =>
            answer(
                mfa({
                    factors: [],
                    recovery_codes_left: 0,
                    trusted_browsers: [],
                }),
            ),
        );
    },
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByText('You have no second factor yet.'),
        ).toBeVisible();
        await expect(
            canvas.getByRole('button', { name: 'Add an authenticator app' }),
        ).toBeVisible();
        await expect(canvas.queryByText(/recovery codes? left/)).toBeNull();
        await expect(
            canvas.queryByRole('list', { name: 'Trusted browsers' }),
        ).toBeNull();
    },
};

/** Every recovery code used: none left, new ones offered. */
export const NoRecoveryCodeLeft: Story = {
    beforeEach: () => {
        users.usersMeMfaGet.mockImplementation(() =>
            answer(mfa({ recovery_codes_left: 0 })),
        );
    },
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByText('0 recovery codes left'),
        ).toBeVisible();
    },
};

const openInBrowser = fn();

/** Off the workspace's address (the desktop app): keys in the browser. */
const authInBrowser = (Story: React.ComponentType) => (
    <TransportContext.Provider value={{ authInBrowser: true }}>
        <Story />
    </TransportContext.Provider>
);

/**
 * In the desktop app: adding a security key opens the Security page in the
 * browser, and says so; the authenticator app is still added here. Back
 * in the window, the list is read again.
 */
export const KeyInTheBrowser: Story = {
    args: { openInBrowser },
    beforeEach: () => openInBrowser.mockReset(),
    decorators: [authInBrowser],
    play: async ({ canvas, canvasElement }) => {
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Add a security key' }),
        );
        await expect(openInBrowser).toHaveBeenCalledTimes(1);
        await expect(canvas.getByText('Add it in your browser')).toBeVisible();
        const body = within(canvasElement.ownerDocument.body);
        await expect(body.queryByRole('dialog')).not.toBeInTheDocument();
        await expect(
            users.usersMeMfaWebauthnOptionsPost,
        ).not.toHaveBeenCalled();

        const reads = users.usersMeMfaGet.mock.calls.length;
        window.dispatchEvent(new Event('focus'));
        await waitFor(() =>
            expect(users.usersMeMfaGet.mock.calls.length).toBeGreaterThan(
                reads,
            ),
        );

        await userEvent.click(
            canvas.getByRole('button', { name: 'Add an authenticator app' }),
        );
        // Visible once the dialog has opened.
        const dialog = await body.findByRole('dialog', {
            name: /authenticator app/i,
        });
        await waitFor(() => expect(dialog).toBeVisible());
        await expect(openInBrowser).toHaveBeenCalledTimes(1);
    },
};

/** Off the workspace's address, nowhere to open: no key to add here. */
export const KeyWithoutBrowser: Story = {
    decorators: [authInBrowser],
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByRole('button', {
                name: 'Add an authenticator app',
            }),
        ).toBeVisible();
        await expect(
            canvas.queryByRole('button', { name: 'Add a security key' }),
        ).not.toBeInTheDocument();
    },
};
