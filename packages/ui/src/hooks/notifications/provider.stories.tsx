import * as React from 'react';

import type {
    IRealtimeConnection,
    IRealtimeFrame,
} from '@busypeople/lib/realtime/client';
import type { NotificationsApi } from '@busypeople/server/client/api';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import NotificationsProvider from '@busypeople/ui/hooks/notifications/provider';
import useNotifications from '@busypeople/ui/hooks/notifications/use';
import RealtimeContext from '@busypeople/ui/hooks/realtime/context';
import realtimeDefault from '@busypeople/ui/hooks/realtime/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor } from 'storybook/test';

const frames = new Set<(frame: IRealtimeFrame) => void>();
const send = (frame: IRealtimeFrame) => {
    for (const listener of frames) listener(frame);
};
const connects = new Set<(info: IRealtimeConnection) => void>();
const onConnected = (listener: (info: IRealtimeConnection) => void) => {
    connects.add(listener);
    return () => connects.delete(listener);
};
/** Back after a cut, some changes missed for good or none. */
const reconnect = (missed: boolean) => {
    for (const listener of [...connects]) {
        listener({ missed, reconnected: true });
    }
};

let unread = 0;
const countGet = fn(async () => ({ data: { unread } }));

const Harness = () => (
    <span data-testid="unread">{useNotifications().unread}</span>
);

const realtime = {
    ...realtimeDefault,
    onConnected,
    subscribe: (listener: (frame: IRealtimeFrame) => void) => {
        frames.add(listener);
        return () => frames.delete(listener);
    },
};
const api = {
    ...apiDefault,
    notifications: {
        notificationsUnreadCountGet: countGet,
    } as unknown as NotificationsApi,
    ready: true,
};
const workspace = { ready: true, workspace: { id: 'w1' } as Workspace };

const meta: Meta<typeof Harness> = {
    beforeEach: () => {
        unread = 3;
        countGet.mockClear();
    },
    component: Harness,
    decorators: [
        (Story) => (
            <APIContext.Provider value={api}>
                <WorkspaceContext.Provider value={workspace}>
                    <RealtimeContext.Provider value={realtime}>
                        <NotificationsProvider>
                            <Story />
                        </NotificationsProvider>
                    </RealtimeContext.Provider>
                </WorkspaceContext.Provider>
            </APIContext.Provider>
        ),
    ],
    title: 'Hooks/NotificationsProvider',
};

export default meta;
type Story = StoryObj<typeof Harness>;

/** Notifications read on another device: read here too. */
export const ReadOnAnotherDevice: Story = {
    play: async ({ canvas }) => {
        const shows = (count: string) =>
            waitFor(() =>
                expect(canvas.getByTestId('unread')).toHaveTextContent(count),
            );
        await shows('3');
        unread = 2;
        send({
            data: { ids: ['n1'] },
            type: 'notifications.read',
            workspace: 'w1',
        });
        await shows('2');
        unread = 0;
        send({
            data: { all: true },
            type: 'notifications.read',
            workspace: 'w1',
        });
        await shows('0');
        // Another workspace's: nothing asked.
        const asked = countGet.mock.calls.length;
        send({
            data: { all: true },
            type: 'notifications.read',
            workspace: 'w2',
        });
        await new Promise((resolve) => setTimeout(resolve, 50));
        await expect(countGet).toHaveBeenCalledTimes(asked);
    },
};

/** Many at once, as after a cut: counted again once. Missed: again. */
export const CountsOncePerBurst: Story = {
    play: async ({ canvas }) => {
        await waitFor(() =>
            expect(canvas.getByTestId('unread')).toHaveTextContent('3'),
        );
        countGet.mockClear();
        unread = 9;
        for (let i = 0; i < 20; i++) {
            send({ type: 'notification', workspace: 'w1' });
        }
        await waitFor(() =>
            expect(canvas.getByTestId('unread')).toHaveTextContent('9'),
        );
        await expect(countGet).toHaveBeenCalledTimes(1);
        reconnect(false);
        await new Promise((resolve) => setTimeout(resolve, 50));
        await expect(countGet).toHaveBeenCalledTimes(1);
        reconnect(true);
        await waitFor(() => expect(countGet).toHaveBeenCalledTimes(2));
    },
};
