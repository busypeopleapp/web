import * as React from 'react';

import type {
    DocumentsApi,
    NotificationsApi,
    WorkspacesApi,
    WorkspacesWorkHoursOutput,
} from '@busypeople/server/client/api';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import AuthContext, { type User } from '@busypeople/ui/hooks/auth/context';
import authDefault from '@busypeople/ui/hooks/auth/default';
import NotificationsProvider from '@busypeople/ui/hooks/notifications/provider';
import ReferencesProvider from '@busypeople/ui/hooks/references/provider';
import useReference from '@busypeople/ui/hooks/references/use';
import TransportContext, {
    type ITransport,
} from '@busypeople/ui/hooks/transport/context';
import WorkHoursProvider from '@busypeople/ui/hooks/work-hours/provider';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';
import { createAppState } from '@busypeople/ui/lib/app-state';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor } from 'storybook/test';

/** Reads of each kind, counted. */
const unreadCount = fn();
const resolveReferences = fn();
const workHours = fn();

const hours: WorkspacesWorkHoursOutput = {
    exempt: [],
    restrictions: { calendar: false, calls: false, chat: false },
    schedule: {},
    time_zone: 'Europe/Paris',
};

/** Something documents refer to: resolved when shown. */
function Harness() {
    useReference('member', 'u2');
    return <p>Shown</p>;
}

/** The providers that read again when the app comes back, on `transport`. */
const withProviders =
    (transport: ITransport) => (Story: React.ComponentType) => {
        unreadCount.mockReset();
        unreadCount.mockResolvedValue({ data: { unread: 0 } });
        resolveReferences.mockReset();
        resolveReferences.mockResolvedValue({ data: {} });
        workHours.mockReset();
        workHours.mockResolvedValue({ data: hours });
        return (
            <TransportContext.Provider value={transport}>
                <APIContext.Provider
                    value={{
                        ...apiDefault,
                        documents: {
                            documentsResolvePost: resolveReferences,
                        } as unknown as DocumentsApi,
                        notifications: {
                            notificationsUnreadCountGet: unreadCount,
                        } as unknown as NotificationsApi,
                        ready: true,
                        workspaces: {
                            workspacesWorkHoursGet: workHours,
                        } as unknown as WorkspacesApi,
                    }}
                >
                    <AuthContext.Provider
                        value={{
                            ...authDefault,
                            ready: true,
                            user: { id: 'u1' } as User,
                        }}
                    >
                        <WorkspaceContext.Provider
                            value={{
                                ready: true,
                                workspace: { id: 'w1' } as Workspace,
                            }}
                        >
                            <WorkHoursProvider>
                                <ReferencesProvider>
                                    <NotificationsProvider>
                                        <Story />
                                    </NotificationsProvider>
                                </ReferencesProvider>
                            </WorkHoursProvider>
                        </WorkspaceContext.Provider>
                    </AuthContext.Provider>
                </APIContext.Provider>
            </TransportContext.Provider>
        );
    };

/** Each read once. */
async function readOnce() {
    await waitFor(() => expect(unreadCount).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(resolveReferences).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(workHours).toHaveBeenCalledTimes(1));
}

/**
 * Fires an event a day later: the work hours, read rarely on focus, are
 * read again then.
 */
function aDayLater(fire: () => void) {
    // By hand: a spy reads the clock itself.
    const real = Date.now;
    const later = real.call(Date) + 24 * 60 * 60 * 1000;
    Date.now = () => later;
    try {
        fire();
    } finally {
        Date.now = real;
    }
}

/** Each read again. */
async function readAgain() {
    await waitFor(() => expect(unreadCount).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(resolveReferences).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(workHours).toHaveBeenCalledTimes(2));
}

/** Nothing read again, a moment later. */
async function notReadAgain() {
    await new Promise((resolve) => setTimeout(resolve, 100));
    await expect(unreadCount).toHaveBeenCalledTimes(1);
    await expect(resolveReferences).toHaveBeenCalledTimes(1);
    await expect(workHours).toHaveBeenCalledTimes(1);
}

const platform = createAppState();

const meta: Meta<typeof Harness> = {
    component: Harness,
    title: 'Hooks/useAppState',
};

export default meta;
type Story = StoryObj<typeof Harness>;

/**
 * By default, the page's events: the window's focus reads the
 * notifications, the references and the work hours again.
 */
export const ThePageByDefault: Story = {
    decorators: [withProviders({})],
    play: async ({ canvas }) => {
        await canvas.findByText('Shown');
        await readOnce();
        aDayLater(() => window.dispatchEvent(new Event('focus')));
        await readAgain();
    },
};

/**
 * The platform's app state (React Native's): its `focus` reads them all
 * again; the page's events mean nothing then.
 */
export const ThePlatformSays: Story = {
    decorators: [withProviders({ appState: platform })],
    play: async ({ canvas }) => {
        await canvas.findByText('Shown');
        await readOnce();
        aDayLater(() => {
            window.dispatchEvent(new Event('focus'));
            document.dispatchEvent(new Event('visibilitychange'));
        });
        await notReadAgain();
        aDayLater(() => platform.emit('focus'));
        await readAgain();
    },
};

/** Shown again, by the platform: the work hours only (the clock moved). */
export const ShownAgain: Story = {
    decorators: [withProviders({ appState: platform })],
    play: async ({ canvas }) => {
        await canvas.findByText('Shown');
        await readOnce();
        aDayLater(() => platform.emit('visible'));
        await waitFor(() => expect(workHours).toHaveBeenCalledTimes(2));
        await expect(unreadCount).toHaveBeenCalledTimes(1);
    },
};
