import * as React from 'react';

import type { IRealtimeFrame } from '@busypeople/lib/realtime/client';
import AuthContext, { type User } from '@busypeople/ui/hooks/auth/context';
import authDefault from '@busypeople/ui/hooks/auth/default';
import useTyping from '@busypeople/ui/hooks/chats/use-typing';
import RealtimeContext from '@busypeople/ui/hooks/realtime/context';
import realtimeDefault from '@busypeople/ui/hooks/realtime/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor } from 'storybook/test';

const listeners = new Set<(frame: IRealtimeFrame) => void>();
const sent: string[] = [];

const frame = (f: Partial<IRealtimeFrame>) => {
    for (const listener of listeners) {
        listener({ chat: 'c', type: 'typing', workspace: 'w', ...f });
    }
};

const withSocket = (Story: React.ComponentType) => (
    <AuthContext.Provider
        value={{ ...authDefault, ready: true, user: { id: 'me' } as User }}
    >
        <WorkspaceContext.Provider
            value={{ ready: true, workspace: { id: 'w' } as Workspace }}
        >
            <RealtimeContext.Provider
                value={{
                    ...realtimeDefault,
                    sendTyping: (chat) => sent.push(chat),
                    status: 'open',
                    subscribe: (listener) => {
                        listeners.add(listener);
                        return () => listeners.delete(listener);
                    },
                }}
            >
                <Story />
            </RealtimeContext.Provider>
        </WorkspaceContext.Provider>
    </AuthContext.Provider>
);

const Harness = () => {
    const { typing, typists } = useTyping('c');
    return (
        <div>
            <span data-testid="typists">{typists.join(',') || 'nobody'}</span>
            <button type="button" onClick={typing}>
                type
            </button>
        </div>
    );
};

const meta: Meta<typeof Harness> = {
    component: Harness,
    decorators: [withSocket],
    title: 'Hooks/useTyping',
};

export default meta;
type Story = StoryObj<typeof Harness>;

/**
 * Others typing in the main timeline show, until they post; the user
 * and threads don't count. Typing tells the socket.
 */
export const FollowsTyping: Story = {
    play: async ({ canvas }) => {
        const typists = canvas.getByTestId('typists');
        frame({ data: { user: 'ann' } });
        frame({ data: { user: 'me' } });
        frame({ data: { thread: 'root', user: 'bob' } });
        frame({ chat: 'other', data: { user: 'eve' } });
        frame({ data: { user: 'bob' } });
        await waitFor(() => expect(typists).toHaveTextContent('ann,bob'));
        frame({
            data: { data: { author: 'ann' }, type: 'message.created' },
            type: 'chat.event',
        });
        await waitFor(() => expect(typists).toHaveTextContent('bob'));
        await userEvent.click(canvas.getByRole('button', { name: 'type' }));
        await expect(sent).toEqual(['c']);
    },
};
