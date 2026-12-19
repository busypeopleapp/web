import * as React from 'react';

import { BrowserSignIn } from '@busypeople/ui/components/browser-sign-in';
import AuthContext, {
    type IAuthValue,
} from '@busypeople/ui/hooks/auth/context';
import authDefault from '@busypeople/ui/hooks/auth/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor } from 'storybook/test';

const signIn = fn<() => Promise<void>>();

/** The app with the platform's session, signed out, and its workspace. */
const withAuth =
    (auth: Partial<IAuthValue> = {}) =>
    (Story: React.ComponentType) => (
        <WorkspaceContext.Provider
            value={{
                ready: true,
                workspace: { id: 'w1', name: 'Acme' } as Workspace,
            }}
        >
            <AuthContext.Provider
                value={{ ...authDefault, ready: true, signIn, ...auth }}
            >
                <Story />
            </AuthContext.Provider>
        </WorkspaceContext.Provider>
    );

const meta: Meta<typeof BrowserSignIn> = {
    beforeEach: () => {
        signIn.mockReset();
        signIn.mockResolvedValue(undefined);
    },
    component: BrowserSignIn,
    decorators: [withAuth()],
    title: 'UI/BrowserSignIn',
};

export default meta;
type Story = StoryObj<typeof BrowserSignIn>;

/**
 * Signed out: the workspace's name and one button, which opens the
 * sign-in in the browser. No form, no provider buttons, no passkey here.
 */
export const OpensTheBrowser: Story = {
    play: async ({ canvas }) => {
        await expect(canvas.getByText('Sign in to Acme')).toBeVisible();
        await expect(canvas.queryByRole('textbox')).toBeNull();
        await expect(canvas.queryByLabelText('Password')).toBeNull();
        await expect(canvas.getAllByRole('button')).toHaveLength(1);
        // No session ended by the server: nothing said.
        await expect(canvas.queryByRole('alert')).toBeNull();

        await userEvent.click(
            canvas.getByRole('button', { name: 'Sign in in your browser' }),
        );
        await waitFor(() => expect(signIn).toHaveBeenCalledOnce());
        // Waiting for the browser: can open it again.
        await canvas.findByText(
            'Finish signing in in your browser: BusyPeople continues here once you’re signed in.',
        );
        await userEvent.click(
            canvas.getByRole('button', { name: 'Open the browser again' }),
        );
        await waitFor(() => expect(signIn).toHaveBeenCalledTimes(2));
    },
};

/** The server ended the last session: said, above the button. */
export const SaysWhyTheSessionEnded: Story = {
    decorators: [withAuth({ signOutReason: 'expired' })],
    play: async ({ canvas }) => {
        await expect(canvas.getByRole('alert')).toHaveTextContent(
            'Your session expired.',
        );
        await expect(
            canvas.getByRole('button', { name: 'Sign in in your browser' }),
        ).toBeEnabled();
    },
};

/** A revoked identity provider is named, as on the web's sign-in page. */
export const NamesTheRevokedProvider: Story = {
    decorators: [
        withAuth({
            signOutMethod: 'google',
            signOutReason: 'sign_in_method_revoked',
        }),
    ],
    play: async ({ canvas }) => {
        await expect(canvas.getByRole('alert')).toHaveTextContent(
            'This workspace no longer allows signing in with Google: sign in another way.',
        );
    },
};

/** The browser couldn't be opened: said, and the button tries again. */
export const SaysTheBrowserFailed: Story = {
    play: async ({ canvas }) => {
        signIn.mockRejectedValueOnce(new Error('no browser'));
        await userEvent.click(
            canvas.getByRole('button', { name: 'Sign in in your browser' }),
        );
        await expect(await canvas.findByRole('alert')).toHaveTextContent(
            'Your browser couldn’t be opened. Try again.',
        );
        await userEvent.click(
            canvas.getByRole('button', { name: 'Sign in in your browser' }),
        );
        await waitFor(() => expect(canvas.queryByRole('alert')).toBeNull());
        await canvas.findByRole('button', { name: 'Open the browser again' });
    },
};

/** On the instance's address, no workspace: BusyPeople itself. */
export const WithoutAWorkspace: Story = {
    decorators: [
        (Story) => (
            <WorkspaceContext.Provider value={{ ready: true }}>
                <Story />
            </WorkspaceContext.Provider>
        ),
    ],
    play: async ({ canvas }) => {
        await expect(canvas.getByText('Sign in to BusyPeople')).toBeVisible();
    },
};
