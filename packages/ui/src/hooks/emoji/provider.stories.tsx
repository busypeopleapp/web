import * as React from 'react';

import type { ICustomEmoji } from '@busypeople/lib/emoji/custom';
import type {
    IRealtimeConnection,
    IRealtimeFrame,
} from '@busypeople/lib/realtime/client';
import type { WorkspacesApi } from '@busypeople/server/client/api';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import CustomEmojiProvider from '@busypeople/ui/hooks/emoji/provider';
import useCustomEmoji from '@busypeople/ui/hooks/emoji/use-custom';
import RealtimeContext from '@busypeople/ui/hooks/realtime/context';
import realtimeDefault from '@busypeople/ui/hooks/realtime/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor } from 'storybook/test';

const PARROT: ICustomEmoji = {
    created_at: '2026-12-01T10:00:00Z',
    created_by: 'u1',
    file: 'f-parrot',
    id: 'e1',
    shortcode: 'parrot',
};

/** What the provider holds: the shortcodes, and the catalog's ids. */
const Harness = () => {
    const { custom, list } = useCustomEmoji();
    return (
        <div>
            <span data-testid="list">
                {list ? list.map((e) => e.shortcode).join(',') : 'loading'}
            </span>
            <span data-testid="custom">
                {custom.map((e) => e.id).join(',')}
            </span>
        </div>
    );
};

/** The realtime hooks a story drives: frames sent, connections made. */
function makeRealtime() {
    const listeners = new Set<(frame: IRealtimeFrame) => void>();
    const connected = new Set<(info: IRealtimeConnection) => void>();
    return {
        connect: (reconnected: boolean) =>
            connected.forEach((l) => l({ missed: reconnected, reconnected })),
        send: (frame: IRealtimeFrame) => listeners.forEach((l) => l(frame)),
        value: {
            ...realtimeDefault,
            onConnected: (l: (info: IRealtimeConnection) => void) => {
                connected.add(l);
                return () => connected.delete(l);
            },
            subscribe: (l: (frame: IRealtimeFrame) => void) => {
                listeners.add(l);
                return () => listeners.delete(l);
            },
        },
    };
}

let realtime = makeRealtime();
const workspacesEmojiGet = fn();

const meta: Meta<typeof Harness> = {
    beforeEach: () => {
        realtime = makeRealtime();
        workspacesEmojiGet.mockReset();
        workspacesEmojiGet.mockResolvedValue({ data: { list: [PARROT] } });
    },
    component: Harness,
    decorators: [
        (Story) => (
            <APIContext.Provider
                value={{
                    ...apiDefault,
                    ready: true,
                    workspaces: {
                        workspacesEmojiGet,
                    } as unknown as WorkspacesApi,
                }}
            >
                <WorkspaceContext.Provider
                    value={{
                        ready: true,
                        workspace: { id: 'w1' } as Workspace,
                    }}
                >
                    <RealtimeContext.Provider value={realtime.value}>
                        <CustomEmojiProvider>
                            <Story />
                        </CustomEmojiProvider>
                    </RealtimeContext.Provider>
                </WorkspaceContext.Provider>
            </APIContext.Provider>
        ),
    ],
    title: 'Hooks/CustomEmojiProvider',
};

export default meta;
type Story = StoryObj<typeof Harness>;

/** Read once, then kept up to date by the workspace's frames only. */
export const FollowsTheFrames: Story = {
    play: async ({ canvas }) => {
        await waitFor(() =>
            expect(canvas.getByTestId('list')).toHaveTextContent('parrot'),
        );
        await expect(canvas.getByTestId('custom')).toHaveTextContent(
            'custom:parrot',
        );
        realtime.send({
            data: {
                action: 'added',
                created_at: '2026-12-02T10:00:00Z',
                created_by: 'u2',
                file: 'f-cat',
                shortcode: 'cat_dance',
            },
            type: 'workspace.emoji',
            workspace: 'w1',
        });
        await waitFor(() =>
            expect(canvas.getByTestId('list')).toHaveTextContent(
                'cat_dance,parrot',
            ),
        );
        // Another workspace's: not this one's.
        realtime.send({
            data: { action: 'deleted', shortcode: 'parrot' },
            type: 'workspace.emoji',
            workspace: 'w2',
        });
        realtime.send({
            data: { action: 'deleted', shortcode: 'cat_dance' },
            type: 'workspace.emoji',
            workspace: 'w1',
        });
        await waitFor(() =>
            expect(canvas.getByTestId('list').textContent).toBe('parrot'),
        );
    },
};

/** Frames sent while away are lost: read again after a reconnection. */
export const ReadsAgainAfterAReconnection: Story = {
    play: async ({ canvas }) => {
        await waitFor(() =>
            expect(canvas.getByTestId('list')).toHaveTextContent('parrot'),
        );
        await expect(workspacesEmojiGet).toHaveBeenCalledTimes(1);
        // The first connection: nothing missed.
        realtime.connect(false);
        workspacesEmojiGet.mockResolvedValue({ data: { list: [] } });
        realtime.connect(true);
        await waitFor(() =>
            expect(canvas.getByTestId('list').textContent).toBe(''),
        );
        await expect(workspacesEmojiGet).toHaveBeenCalledTimes(2);
    },
};
