import * as React from 'react';

import type {
    IRealtimeConnection,
    IRealtimeFrame,
} from '@busypeople/lib/realtime/client';
import type { WorkspaceState } from '@busypeople/lib/workspaces/state';
import RealtimeContext from '@busypeople/ui/hooks/realtime/context';
import realtimeDefault from '@busypeople/ui/hooks/realtime/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import useWorkspaceStateSync from '@busypeople/ui/hooks/workspace/use-state-sync';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor } from 'storybook/test';

const WORKSPACE = 'w1';

// The socket's listeners, for the stories to play frames and reconnects.
const frames = new Set<(frame: IRealtimeFrame) => void>();
const connects = new Set<(info: IRealtimeConnection) => void>();
const refresh = fn();

const Harness = () => {
    useWorkspaceStateSync();
    const { locked, readOnly, state } = useWorkspaceState();
    return (
        <dl>
            <dt>state</dt>
            <dd data-testid="state">{state}</dd>
            <dt>read-only</dt>
            <dd data-testid="read-only">{String(readOnly)}</dd>
            <dt>locked</dt>
            <dd data-testid="locked">{String(locked)}</dd>
        </dl>
    );
};

/** A workspace whose state the frames change, over a fake socket. */
const WithWorkspace = ({ children }: React.PropsWithChildren) => {
    const [state, setState] = React.useState<WorkspaceState>('active');
    return (
        <RealtimeContext.Provider
            value={{
                ...realtimeDefault,
                onConnected: (listener) => {
                    connects.add(listener);
                    return () => connects.delete(listener);
                },
                subscribe: (listener) => {
                    frames.add(listener);
                    return () => frames.delete(listener);
                },
            }}
        >
            <WorkspaceContext.Provider
                value={{
                    ready: true,
                    refresh,
                    setState,
                    state,
                    workspace: { id: WORKSPACE } as Workspace,
                }}
            >
                {children}
            </WorkspaceContext.Provider>
        </RealtimeContext.Provider>
    );
};

const play = (frame: IRealtimeFrame) => {
    for (const listener of frames) listener(frame);
};

const meta: Meta<typeof Harness> = {
    beforeEach: () => {
        refresh.mockReset();
    },
    component: Harness,
    decorators: [
        (Story) => (
            <WithWorkspace>
                <Story />
            </WithWorkspace>
        ),
    ],
    title: 'Hooks/useWorkspaceStateSync',
};

export default meta;
type Story = StoryObj<typeof Harness>;

/** A `workspace.state` frame switches the state at once, and back. */
export const FollowsFrames: Story = {
    play: async ({ canvas }) => {
        await expect(canvas.getByTestId('state')).toHaveTextContent('active');

        play({
            data: { state: 'read_only' },
            type: 'workspace.state',
            workspace: WORKSPACE,
        });
        await waitFor(() =>
            expect(canvas.getByTestId('read-only')).toHaveTextContent('true'),
        );

        play({
            data: { state: 'locked' },
            type: 'workspace.state',
            workspace: WORKSPACE,
        });
        await waitFor(() =>
            expect(canvas.getByTestId('locked')).toHaveTextContent('true'),
        );

        play({
            data: { state: 'active' },
            type: 'workspace.state',
            workspace: WORKSPACE,
        });
        await waitFor(() =>
            expect(canvas.getByTestId('state')).toHaveTextContent('active'),
        );
    },
};

/** Another workspace's frames, or other frames, change nothing. */
export const IgnoresOthers: Story = {
    play: async ({ canvas }) => {
        play({
            data: { state: 'locked' },
            type: 'workspace.state',
            workspace: 'w2',
        });
        play({ data: { state: 'locked' }, type: 'chat.message' });
        await new Promise((r) => setTimeout(r, 50));
        await expect(canvas.getByTestId('state')).toHaveTextContent('active');
    },
};

/** Read again when changes were missed for good, not after each cut. */
export const ReadsAgainWhenMissed: Story = {
    play: async () => {
        for (const listener of connects)
            listener({ missed: false, reconnected: false });
        for (const listener of connects)
            listener({ missed: false, reconnected: true });
        await expect(refresh).not.toHaveBeenCalled();
        for (const listener of connects)
            listener({ missed: true, reconnected: true });
        await expect(refresh).toHaveBeenCalledTimes(1);
    },
};
