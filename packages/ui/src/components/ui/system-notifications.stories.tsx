import { useState } from 'react';

import type { IRealtimeFrame } from '@busypeople/lib/realtime/client';
import type { NotificationsApi } from '@busypeople/server/client/api';
import type { Notification } from '@busypeople/ui/components/notification-item';
import { SystemNotifications } from '@busypeople/ui/components/system-notifications';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import AuthContext from '@busypeople/ui/hooks/auth/context';
import authDefault from '@busypeople/ui/hooks/auth/default';
import NotificationsContext from '@busypeople/ui/hooks/notifications/context';
import RealtimeContext from '@busypeople/ui/hooks/realtime/context';
import realtimeDefault from '@busypeople/ui/hooks/realtime/default';
import ReferencesContext from '@busypeople/ui/hooks/references/context';
import referencesDefault from '@busypeople/ui/hooks/references/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor } from 'storybook/test';

/** What the server lists as the newest unread notifications. */
let unreadList: Notification[] = [];

const notificationsGet = fn(async () => ({ data: { list: unreadList } }));
const notify = fn();
const setBadge = fn();
const listeners = new Set<(frame: IRealtimeFrame) => void>();

/** The server tells the member they were notified. */
function notified() {
    for (const listener of listeners) {
        listener({
            data: { kind: 'document.mention' },
            type: 'notification',
            workspace: 'w1',
        });
    }
}

function mention(id: string, actor: string): Notification {
    return {
        actor,
        created_at: new Date().toISOString(),
        data: { block: 'b1', document: 'd1' },
        id,
        kind: 'document.mention',
        read_at: null,
    };
}

/**
 * The providers it reads, with buttons changing the unread count, signing
 * out, and taking it away.
 */
function Harness({ focused }: { focused: boolean }) {
    const [unread, setUnread] = useState(2);
    const [signedIn, setSignedIn] = useState(true);
    const [mounted, setMounted] = useState(true);
    return (
        <APIContext.Provider
            value={{
                ...apiDefault,
                notifications: {
                    notificationsGet,
                } as unknown as NotificationsApi,
                ready: true,
            }}
        >
            <AuthContext.Provider
                value={{
                    ...authDefault,
                    ready: true,
                    signedIn,
                    user: signedIn
                        ? ({ id: 'me' } as typeof authDefault.user)
                        : undefined,
                }}
            >
                <WorkspaceContext.Provider
                    value={{
                        ready: true,
                        workspace: { id: 'w1', name: 'Acme' } as Workspace,
                    }}
                >
                    <RealtimeContext.Provider
                        value={{
                            ...realtimeDefault,
                            subscribe: (listener) => {
                                listeners.add(listener);
                                return () => listeners.delete(listener);
                            },
                        }}
                    >
                        <NotificationsContext.Provider
                            value={{
                                markRead: async () => undefined,
                                refresh: () => undefined,
                                unread,
                                version: 0,
                            }}
                        >
                            <ReferencesContext.Provider
                                value={{
                                    ...referencesDefault,
                                    active: true,
                                    get: ((kind: string) =>
                                        kind === 'document'
                                            ? { name: 'Specs' }
                                            : kind === 'member'
                                              ? { first_name: 'Ada' }
                                              : undefined) as typeof referencesDefault.get,
                                }}
                            >
                                <button
                                    type="button"
                                    onClick={() => setUnread((n) => n + 1)}
                                >
                                    One more
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setUnread(0)}
                                >
                                    All read
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setSignedIn(false)}
                                >
                                    Sign out
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setMounted(false)}
                                >
                                    Leave
                                </button>
                                {mounted && (
                                    <SystemNotifications
                                        hasFocus={() => focused}
                                        notify={notify}
                                        setBadge={setBadge}
                                    />
                                )}
                            </ReferencesContext.Provider>
                        </NotificationsContext.Provider>
                    </RealtimeContext.Provider>
                </WorkspaceContext.Provider>
            </AuthContext.Provider>
        </APIContext.Provider>
    );
}

const meta: Meta<typeof Harness> = {
    args: { focused: false },
    beforeEach: () => {
        unreadList = [];
        listeners.clear();
        notificationsGet.mockClear();
        notify.mockClear();
        setBadge.mockClear();
    },
    component: Harness,
    title: 'UI/SystemNotifications',
};

export default meta;
type Story = StoryObj<typeof Harness>;

/**
 * The app's icon shows the unread count as it changes, and nothing once
 * signed out or the workspace left.
 */
export const BadgeFollowsUnread: Story = {
    play: async ({ canvas }) => {
        await waitFor(() => expect(setBadge).toHaveBeenLastCalledWith(2));
        await userEvent.click(canvas.getByRole('button', { name: 'One more' }));
        await waitFor(() => expect(setBadge).toHaveBeenLastCalledWith(3));
        await userEvent.click(canvas.getByRole('button', { name: 'All read' }));
        await waitFor(() => expect(setBadge).toHaveBeenLastCalledWith(0));
        await userEvent.click(canvas.getByRole('button', { name: 'One more' }));
        await waitFor(() => expect(setBadge).toHaveBeenLastCalledWith(1));
        await userEvent.click(canvas.getByRole('button', { name: 'Sign out' }));
        await waitFor(() => expect(setBadge).toHaveBeenLastCalledWith(0));
    },
};

/** The workspace left (the layout gone): no count on the icon. */
export const BadgeClearedOnLeave: Story = {
    play: async ({ canvas }) => {
        await waitFor(() => expect(setBadge).toHaveBeenLastCalledWith(2));
        await userEvent.click(canvas.getByRole('button', { name: 'Leave' }));
        await waitFor(() => expect(setBadge).toHaveBeenLastCalledWith(0));
    },
};

/**
 * In the background, a new notification shows outside the page, worded as
 * the bell words it, the workspace as its title. Those unread before are
 * not shown again.
 */
export const NotifiesWhenUnfocused: Story = {
    beforeEach: () => {
        unreadList = [mention('old', 'u1')];
    },
    play: async () => {
        // The ones there before are read once, at the start.
        await waitFor(() => expect(notificationsGet).toHaveBeenCalledTimes(1));
        await waitFor(() => expect(listeners.size).toBe(1));
        // Read before the list changed: wait for it to be kept.
        await new Promise((resolve) => setTimeout(resolve, 50));
        unreadList = [mention('new', 'u1'), mention('old', 'u1')];
        notified();
        await waitFor(() =>
            expect(notify).toHaveBeenCalledWith({
                body: 'Ada mentioned you in Specs',
                title: 'Acme',
            }),
        );
        await expect(notify).toHaveBeenCalledTimes(1);
    },
};

/** The page has the focus: the bell says it, nothing shows outside. */
export const NotWhenFocused: Story = {
    args: { focused: true },
    play: async () => {
        await waitFor(() => expect(listeners.size).toBe(1));
        unreadList = [mention('new', 'u1')];
        notified();
        await new Promise((resolve) => setTimeout(resolve, 200));
        await expect(notify).not.toHaveBeenCalled();
        // Only the read at the start: none for the frame.
        await expect(notificationsGet).toHaveBeenCalledTimes(1);
    },
};

/** What the member did themselves never notifies them. */
export const NotForOwnActions: Story = {
    play: async () => {
        await waitFor(() => expect(notificationsGet).toHaveBeenCalledTimes(1));
        await waitFor(() => expect(listeners.size).toBe(1));
        unreadList = [mention('mine', 'me')];
        notified();
        await waitFor(() => expect(notificationsGet).toHaveBeenCalledTimes(2));
        await new Promise((resolve) => setTimeout(resolve, 200));
        await expect(notify).not.toHaveBeenCalled();
    },
};
