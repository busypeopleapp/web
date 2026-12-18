import * as React from 'react';

import type {
    CallsrestCallAccessOutput as CallAccess,
    CallsrestCallOutput as Call,
} from '@busypeople/server/client/api';
import { CallView } from '@busypeople/ui/components/call-view';
import useCallSession, {
    type ICallTransport,
} from '@busypeople/ui/hooks/calls/use-session';
import {
    loadCallSetup,
    saveCallSetup,
} from '@busypeople/ui/lib/call-setup-storage';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor } from 'storybook/test';

const KEY = 'story-call';

/** Where these calls belong: an event, no chat. */
interface ITarget {
    event: string;
}

const call: Call = {
    chat: null,
    id: 'call-1',
    kind: 'audio',
    participants: [
        { device: 'd1', joined_at: '', user: 'ada' },
        { device: 'd2', joined_at: '', user: 'me' },
    ],
    started_at: new Date().toISOString(),
    started_by: 'ada',
} as unknown as Call;

/** The media servers opened, newest last. */
const sockets: FakeSocket[] = [];

/** A media server that answers nothing, closed by the stories. */
class FakeSocket {
    static readonly CLOSED = 3;
    static readonly OPEN = 1;
    onclose: ((e: { code: number; reason: string }) => void) | null = null;
    onmessage: null | (() => void) = null;
    onopen: (() => void) | null = null;
    readyState = 0;

    constructor() {
        sockets.push(this);
    }

    close() {
        this.readyState = FakeSocket.CLOSED;
    }

    send() {
        // Nobody listens.
    }
}

const access = {
    call,
    sfu: {
        expires_at: new Date(Date.now() + 3_600_000).toISOString(),
        token: 't',
        url: 'ws://sfu.invalid',
    },
} as unknown as CallAccess;

const join = fn<ICallTransport<ITarget>['join']>();
const leave = fn<ICallTransport<ITarget>['leave']>();
const transport: ICallTransport<ITarget> = { join, leave };

const Harness = () => {
    const session = useCallSession<ITarget>({
        me: 'me',
        ready: true,
        storageKey: KEY,
        transport,
    });
    const enter = async () => {
        const prepared = await session.prepare('audio', false);
        if (prepared) {
            session.enter({ event: 'e1' }, 'audio', access, prepared);
        }
    };
    return (
        <>
            <button type="button" onClick={() => void enter()}>
                Enter
            </button>
            <output>{JSON.stringify(session.notice)}</output>
            <CallView
                avatarOf={(user) => <span>{user[0]}</span>}
                backgrounds={{ builtins: [] }}
                calls={session}
                me="me"
                nameOf={(user) => (user === 'ada' ? 'Ada' : user)}
                title="Review"
            />
        </>
    );
};

const meta: Meta<typeof Harness> = {
    beforeEach: () => {
        const own = window.WebSocket;
        const media = navigator.mediaDevices;
        const getUserMedia = media.getUserMedia.bind(media);
        const setup = loadCallSetup();
        sockets.length = 0;
        join.mockReset().mockResolvedValue(access);
        leave.mockReset().mockResolvedValue(undefined);
        window.WebSocket = FakeSocket as unknown as typeof WebSocket;
        media.getUserMedia = () =>
            Promise.reject(new DOMException('None', 'NotFoundError'));
        saveCallSetup({ ...setup, remember: true });
        sessionStorage.removeItem(KEY);
        return () => {
            window.WebSocket = own;
            media.getUserMedia = getUserMedia;
            saveCallSetup(setup);
            sessionStorage.removeItem(KEY);
        };
    },
    component: Harness,
    title: 'Hooks/useCallSession',
};

export default meta;
type Story = StoryObj<typeof Harness>;

// The media server closes the call's socket.
const closeWith = async (code: number, reason = '') => {
    await waitFor(() => expect(sockets.length).toBeGreaterThan(0));
    sockets.at(-1)?.onclose?.({ code, reason });
};

/** A call that belongs to no chat: entered, its people named, left. */
export const WithoutAChat: Story = {
    play: async ({ canvas }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'Enter' }));
        await expect(
            await canvas.findByRole('button', { name: 'Ada' }),
        ).toBeInTheDocument();
        await expect(canvas.queryByRole('button', { name: 'me' })).toBeNull();
        await expect(JSON.parse(sessionStorage.getItem(KEY)!)).toEqual({
            callId: 'call-1',
            event: 'e1',
            kind: 'audio',
        });
        await userEvent.click(canvas.getByRole('button', { name: 'Leave' }));
        await expect(leave).toHaveBeenCalledWith(
            { event: 'e1' },
            'call-1',
            sessionStorage.getItem(`${KEY}-device`),
        );
        await expect(sessionStorage.getItem(KEY)).toBeNull();
    },
};

/** Access withdrawn: out at once, said, and no way back tried. */
export const Revoked: Story = {
    play: async ({ canvas }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'Enter' }));
        await closeWith(4403);
        await expect(
            await canvas.findByText('{"kind":"revoked"}'),
        ).toBeInTheDocument();
        await expect(canvas.queryByRole('region', { name: 'Call' })).toBeNull();
        await expect(join).not.toHaveBeenCalled();
        await expect(sockets).toHaveLength(1);
    },
};

/** Ended by who started it: why and who, from the media server alone. */
export const EndedByStarter: Story = {
    play: async ({ canvas }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'Enter' }));
        await closeWith(4410, 'initiator');
        await expect(
            await canvas.findByText(
                '{"by":"ada","kind":"ended","reason":"initiator"}',
            ),
        ).toBeInTheDocument();
    },
};

/** Not let back in after its token was refused: said, not just closed. */
export const RejoinRefused: Story = {
    play: async ({ canvas }) => {
        join.mockRejectedValue(new Error('refused'));
        await userEvent.click(canvas.getByRole('button', { name: 'Enter' }));
        await closeWith(4401);
        await expect(
            await canvas.findByText('{"kind":"refused","message":""}'),
        ).toBeInTheDocument();
        await expect(canvas.queryByRole('region', { name: 'Call' })).toBeNull();
    },
};

const keepACall = () => {
    sessionStorage.setItem(
        KEY,
        JSON.stringify({ callId: 'call-1', event: 'e1', kind: 'audio' }),
    );
};

/** Reloaded in a call: back into it, where it belongs. */
export const ComesBackAfterAReload: Story = {
    beforeEach: keepACall,
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByRole('region', { name: 'Call' }),
        ).toBeInTheDocument();
        await expect(join).toHaveBeenCalledWith(
            { event: 'e1' },
            'call-1',
            expect.any(String),
        );
        await userEvent.click(canvas.getByRole('button', { name: 'Leave' }));
    },
};

/** Reloaded, but not let back in: said, and the call forgotten. */
export const ReloadRefused: Story = {
    beforeEach: () => {
        keepACall();
        join.mockRejectedValue(new Error('refused'));
    },
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByText('{"kind":"refused","message":""}'),
        ).toBeInTheDocument();
        await expect(sessionStorage.getItem(KEY)).toBeNull();
    },
};
