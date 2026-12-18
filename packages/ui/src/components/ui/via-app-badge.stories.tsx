import * as React from 'react';

import { ViaAppBadge } from '@busypeople/ui/components/via-app-badge';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import WorkspaceSettingsContext from '@busypeople/ui/hooks/workspace-settings/context';
import settingsDefault from '@busypeople/ui/hooks/workspace-settings/default';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

const api = 'https://api.example.com';

/** An inline logo, on no host: what an API-served one looks like. */
const LOGO =
    'data:image/svg+xml,' +
    encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><circle cx="8" cy="8" r="8" fill="#c15f3c"/></svg>',
    );

/** Providers with the API at `api`, the setting on or off. */
const withSettings =
    (showAIContent: boolean) => (Story: React.ComponentType) => (
        <APIContext.Provider value={{ ...apiDefault, serverURL: api }}>
            <WorkspaceSettingsContext.Provider
                value={{ ...settingsDefault, ready: true, showAIContent }}
            >
                <Story />
            </WorkspaceSettingsContext.Provider>
        </APIContext.Provider>
    );

const meta: Meta<typeof ViaAppBadge> = {
    args: { via: { id: 'c1', logo_uri: LOGO, name: 'Claude' } },
    component: ViaAppBadge,
    decorators: [withSettings(true)],
    title: 'UI/ViaAppBadge',
};

export default meta;
type Story = StoryObj<typeof ViaAppBadge>;

/** Written with an app that has a logo: the logo, the app on hover. */
export const Written: Story = {
    play: async ({ canvas, canvasElement }) => {
        const badge = canvas.getByRole('img', { name: 'Written with Claude' });
        await expect(badge.querySelector('img')).toHaveAttribute('src', LOGO);
        await userEvent.hover(badge);
        await waitFor(() =>
            expect(
                within(canvasElement.ownerDocument.body).getByRole('tooltip'),
            ).toHaveTextContent('Written with Claude'),
        );
    },
};

/** Last changed by an app, its name shown too (in a sentence). */
export const UpdatedNamed: Story = {
    args: { kind: 'updated', named: true },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('img', { name: 'Updated with Claude' }),
        ).toHaveTextContent('Claude');
    },
};

/** An app gone from the server, or without a logo: the sparkle. */
export const NoLogo: Story = {
    args: { via: { id: null, logo_uri: null, name: 'Old app' } },
    play: async ({ canvas }) => {
        const badge = canvas.getByRole('img', { name: 'Written with Old app' });
        await expect(badge.querySelector('img')).toBeNull();
        await expect(badge.querySelector('svg')).not.toBeNull();
    },
};

/** Written by a member: nothing. */
export const NoApp: Story = {
    args: { via: null },
    play: async ({ canvasElement }) => {
        await expect(
            canvasElement.querySelector('[data-slot="via-app-badge"]'),
        ).toBeNull();
    },
};

/** The workspace doesn't show AI content: nothing, even with an app. */
export const SettingOff: Story = {
    decorators: [withSettings(false)],
    play: async ({ canvasElement }) => {
        await expect(
            canvasElement.querySelector('[data-slot="via-app-badge"]'),
        ).toBeNull();
    },
};
