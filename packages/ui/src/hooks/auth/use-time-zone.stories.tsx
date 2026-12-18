import * as React from 'react';

import type { IRealtimeFrame } from '@busypeople/lib/realtime/client';
import AuthContext, { type User } from '@busypeople/ui/hooks/auth/context';
import authDefault from '@busypeople/ui/hooks/auth/default';
import useTimeZone from '@busypeople/ui/hooks/auth/use-time-zone';
import useUserUpdates from '@busypeople/ui/hooks/auth/use-user-updates';
import RealtimeContext from '@busypeople/ui/hooks/realtime/context';
import realtimeDefault from '@busypeople/ui/hooks/realtime/default';
import { DEVICE_ZONE } from '@busypeople/ui/lib/time-zone';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';

const listeners = new Set<(frame: IRealtimeFrame) => void>();
const send = (frame: IRealtimeFrame) => {
    for (const listener of listeners) listener(frame);
};

const Harness = () => {
    useUserUpdates();
    return <span data-testid="zone">{useTimeZone()}</span>;
};

/** A user with `zone`, kept in state as the auth provider does. */
const withUser =
    (zone: null | string) =>
    (Story: React.ComponentType): React.ReactElement => {
        const Providers = () => {
            const [user, setUser] = React.useState<User>({
                id: 'me',
                time_zone: zone,
            } as User);
            return (
                <RealtimeContext.Provider
                    value={{
                        ...realtimeDefault,
                        subscribe: (listener) => {
                            listeners.add(listener);
                            return () => listeners.delete(listener);
                        },
                    }}
                >
                    <AuthContext.Provider
                        value={{
                            ...authDefault,
                            ready: true,
                            updateUser: (changes) =>
                                setUser((u) => ({ ...u, ...changes })),
                            user,
                        }}
                    >
                        <Story />
                    </AuthContext.Provider>
                </RealtimeContext.Provider>
            );
        };
        return <Providers />;
    };

const meta: Meta<typeof Harness> = {
    component: Harness,
    title: 'Hooks/useTimeZone',
};

export default meta;
type Story = StoryObj<typeof Harness>;

/** No zone set: the device's. */
export const Device: Story = {
    decorators: [withUser(null)],
    play: async ({ canvas }) => {
        await expect(canvas.getByTestId('zone')).toHaveTextContent(DEVICE_ZONE);
    },
};

/** The user's zone. */
export const Chosen: Story = {
    decorators: [withUser('Asia/Tokyo')],
    play: async ({ canvas }) => {
        await expect(canvas.getByTestId('zone')).toHaveTextContent(
            'Asia/Tokyo',
        );
    },
};

/** Changed in another tab: followed; another user's change: ignored. */
export const ChangedElsewhere: Story = {
    decorators: [withUser(null)],
    play: async ({ canvas }) => {
        send({
            data: { time_zone: 'Asia/Tokyo', user: 'someone-else' },
            type: 'user.updated',
        });
        await expect(canvas.getByTestId('zone')).toHaveTextContent(DEVICE_ZONE);
        send({
            data: { locale: 'fr_FR', time_zone: 'Asia/Tokyo', user: 'me' },
            type: 'user.updated',
        });
        await waitFor(() =>
            expect(canvas.getByTestId('zone')).toHaveTextContent('Asia/Tokyo'),
        );
        send({
            data: { locale: 'fr_FR', time_zone: null, user: 'me' },
            type: 'user.updated',
        });
        await waitFor(() =>
            expect(canvas.getByTestId('zone')).toHaveTextContent(DEVICE_ZONE),
        );
    },
};

/** A zone this browser doesn't know: the device's. */
export const Unknown: Story = {
    decorators: [withUser('Mars/Olympus_Mons')],
    play: async ({ canvas }) => {
        await expect(canvas.getByTestId('zone')).toHaveTextContent(DEVICE_ZONE);
    },
};
