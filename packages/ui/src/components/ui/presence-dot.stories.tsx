import * as React from 'react';

import { PresenceStore } from '@busypeople/lib/realtime/presence';
import type { RealtimeApi, WorkspacesApi } from '@busypeople/server/client/api';
import { PresenceDot } from '@busypeople/ui/components/presence-dot';
import { UserAvatar } from '@busypeople/ui/components/user';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import RealtimeContext from '@busypeople/ui/hooks/realtime/context';
import realtimeDefault from '@busypeople/ui/hooks/realtime/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';

const presence = new PresenceStore();

const withPresence = (Story: React.ComponentType) => (
    <APIContext.Provider
        value={{
            ...apiDefault,
            realtime: {
                // Everyone is known through the store below.
                realtimePresenceGet: () =>
                    Promise.resolve({ data: { list: [] } }),
            } as unknown as RealtimeApi,
            workspaces: {
                workspacesMembersBatchGet: (_w: string, ids: string[] = []) =>
                    Promise.resolve({
                        data: {
                            list: ids.map((id) => ({
                                email: `${id}@example.com`,
                                first_name: 'Ann',
                                is_admin: false,
                                last_name: 'Lee',
                                since: '2026-01-01T00:00:00Z',
                                user_id: id,
                            })),
                        },
                    }),
            } as unknown as WorkspacesApi,
        }}
    >
        <WorkspaceContext.Provider
            value={{ ready: true, workspace: { id: 'presence' } as Workspace }}
        >
            <RealtimeContext.Provider
                value={{ ...realtimeDefault, presence, status: 'open' }}
            >
                <Story />
            </RealtimeContext.Provider>
        </WorkspaceContext.Provider>
    </APIContext.Provider>
);

// The same person twice: with and without their presence.
function Avatars() {
    const { workspaces } = React.useContext(APIContext);
    return (
        <div style={{ display: 'flex', gap: 8 }}>
            <UserAvatar
                api={workspaces}
                id="u5"
                presence
                workspaceId="presence"
            />
            <UserAvatar api={workspaces} id="u5" workspaceId="presence" />
        </div>
    );
}

const meta: Meta<typeof PresenceDot> = {
    component: PresenceDot,
    decorators: [withPresence],
    title: 'UI/PresenceDot',
};

export default meta;
type Story = StoryObj<typeof PresenceDot>;

/** Online, away, do not disturb; nothing when offline. Follows changes. */
export const Statuses: Story = {
    play: async ({ canvas, canvasElement }) => {
        presence.set([
            { status: 'online', user: 'u1' },
            { status: 'away', user: 'u2' },
            { status: 'dnd', user: 'u3' },
            { status: 'offline', user: 'u4' },
        ]);
        await waitFor(() =>
            expect(canvas.getByRole('img', { name: 'Online' })).toBeVisible(),
        );
        await expect(canvas.getByRole('img', { name: 'Away' })).toBeVisible();
        await expect(
            canvas.getByRole('img', { name: 'Do not disturb' }),
        ).toBeVisible();
        await expect(
            canvasElement.querySelectorAll('[data-slot="presence-dot"]'),
        ).toHaveLength(3);
        presence.set([{ status: 'offline', user: 'u1' }]);
        await waitFor(() =>
            expect(canvas.queryByRole('img', { name: 'Online' })).toBeNull(),
        );
    },
    render: () => (
        <div style={{ display: 'flex', gap: 8 }}>
            {['u1', 'u2', 'u3', 'u4'].map((u) => (
                <PresenceDot key={u} user={u} />
            ))}
        </div>
    ),
};

/** Away because idle on every device: the away dot, with its own label. */
export const AwayWhenInactive: Story = {
    play: async ({ canvas }) => {
        presence.set([{ auto: true, status: 'away', user: 'u6' }]);
        const dot = await canvas.findByRole('img', {
            name: 'Away (inactive)',
        });
        await expect(dot).toBeVisible();
        await expect(dot).toHaveAttribute('data-status', 'away');
        await expect(dot).toHaveAttribute('data-auto', '');
        // Chosen: the plain label.
        presence.set([{ status: 'away', user: 'u6' }]);
        await waitFor(() =>
            expect(canvas.getByRole('img', { name: 'Away' })).toBeVisible(),
        );
    },
    render: () => <PresenceDot user="u6" />,
};

/** An avatar shows the dot only when asked to. */
export const OnAnAvatar: Story = {
    play: async ({ canvasElement }) => {
        presence.set([{ status: 'online', user: 'u5' }]);
        // Members are looked up in batches, on an interval.
        await waitFor(
            () =>
                expect(
                    canvasElement.querySelectorAll(
                        '[data-slot="presence-dot"]',
                    ),
                ).toHaveLength(1),
            { timeout: 3000 },
        );
    },
    render: () => <Avatars />,
};
