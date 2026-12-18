import { SignInMethods } from '@busypeople/ui/components/sign-in-methods';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';

const meta: Meta<typeof SignInMethods> = {
    args: { connections: [], providers: [] },
    component: SignInMethods,
    decorators: [
        (Story) => (
            <div style={{ maxWidth: 360 }}>
                <Story />
            </div>
        ),
    ],
    title: 'UI/SignInMethods',
};

export default meta;
type Story = StoryObj<typeof SignInMethods>;

/** Today's workspaces: password only, no button. */
export const None: Story = {
    play: async ({ canvas }) => {
        await expect(canvas.queryByRole('list')).toBeNull();
    },
};

/**
 * Providers then connections, in the server's order, each to its start
 * URL; an LDAP connection signs in through the form, without a button.
 */
export const ProvidersAndConnections: Story = {
    args: {
        connections: [
            {
                id: 'c1',
                kind: 'oidc',
                name: 'Acme SSO',
                start_url: 'https://api.example.com/auth/sso/c1/start',
            },
            { id: 'c2', kind: 'ldap', name: 'Acme directory' },
        ],
        providers: [
            {
                id: 'google',
                name: 'Google',
                start_url:
                    'https://api.example.com/auth/google/start?workspace=w1',
            },
            {
                id: 'github',
                name: 'GitHub',
                start_url:
                    'https://api.example.com/auth/github/start?workspace=w1',
            },
        ],
    },
    play: async ({ canvas }) => {
        const links = canvas.getAllByRole('link');
        await expect(links.map((l) => l.textContent)).toEqual([
            'Continue with Google',
            'Continue with GitHub',
            'Sign in with Acme SSO',
        ]);
        await expect(links[2]).toHaveAttribute(
            'href',
            'https://api.example.com/auth/sso/c1/start',
        );
        await expect(canvas.queryByText(/Acme directory/)).toBeNull();
        // Each with its logo, decorative.
        for (const link of links) {
            await expect(link.querySelector('svg')).toHaveAttribute(
                'aria-hidden',
                'true',
            );
        }
    },
};

/** Signing in from a page: the providers' sign-ins come back to it. */
export const WithReturn: Story = {
    args: {
        providers: [
            {
                id: 'google',
                name: 'Google',
                start_url:
                    'https://api.example.com/auth/google/start?workspace=w1',
            },
        ],
        returnTo: '/projects/p1?tab=tasks',
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('link', { name: 'Continue with Google' }),
        ).toHaveAttribute(
            'href',
            'https://api.example.com/auth/google/start?workspace=w1&return=%2Fprojects%2Fp1%3Ftab%3Dtasks',
        );
    },
};
