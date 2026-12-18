import * as React from 'react';

import type { IRealtimeFrame } from '@busypeople/lib/realtime/client';
import type {
    CalendarsApi,
    ChatsApi,
    CallsrestCallOutput as Call,
} from '@busypeople/server/client/api';
import { CallPanel } from '@busypeople/ui/components/call-panel';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import AuthContext, { type User } from '@busypeople/ui/hooks/auth/context';
import authDefault from '@busypeople/ui/hooks/auth/default';
import CallsProvider from '@busypeople/ui/hooks/calls/provider';
import useCalls from '@busypeople/ui/hooks/calls/use';
import RealtimeContext from '@busypeople/ui/hooks/realtime/context';
import realtimeDefault from '@busypeople/ui/hooks/realtime/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';
import {
    loadCallSetup,
    saveCallSetup,
} from '@busypeople/ui/lib/call-setup-storage';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor } from 'storybook/test';

const ME = 'me';

const call: Call = {
    chat: 'general',
    id: 'call-1',
    kind: 'video',
    participants: [],
    started_at: new Date().toISOString(),
    started_by: ME,
} as unknown as Call;

// A server that lets the user in a call without a media server: the call
// says so, and the camera and microphone are this tab's own.
const api = {
    chatsIdCallsCallIdLeavePost: () => Promise.resolve({ data: {} }),
    chatsIdCallsCurrentGet: () =>
        Promise.reject(Object.assign(new Error('none'), { response: {} })),
    chatsIdCallsPost: () => Promise.resolve({ data: { call } }),
} as unknown as ChatsApi;

// An event's call, the same way; `frames` tells its live changes.
const eventCall = { ...call, chat: null, event: 'e1' } as unknown as Call;
const startEvent = fn(() => Promise.resolve({ data: { call: eventCall } }));
const endEvent = fn(() => Promise.resolve({ data: {} }));
const calendarsAPI = {
    calendarsEventsIdCallEndPost: endEvent,
    calendarsEventsIdCallLeavePost: () => Promise.resolve({ data: {} }),
    calendarsEventsIdCallPost: startEvent,
} as unknown as CalendarsApi;
const frames = new Set<(frame: IRealtimeFrame) => void>();
const subscribe = (listener: (frame: IRealtimeFrame) => void) => {
    frames.add(listener);
    return () => frames.delete(listener);
};

/** What `getUserMedia` does for each device, the next time it's asked. */
interface IDevices {
    camera: null | string;
    microphone: null | string;
}

/**
 * Replaces `getUserMedia`: each device gives a track, or throws the error
 * named in `devices` (changed by a story to free a device). Its cleanup
 * puts everything back.
 */
function mockDevices(devices: IDevices) {
    const media = navigator.mediaDevices;
    const own = media.getUserMedia.bind(media);
    const audio = new AudioContext();
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 180;
    const context = canvas.getContext('2d')!;
    const paint = setInterval(() => {
        context.fillStyle = '#3a6';
        context.fillRect(0, 0, 320, 180);
    }, 50);
    media.getUserMedia = (constraints?: MediaStreamConstraints) => {
        const kind = constraints?.video ? 'camera' : 'microphone';
        const error = devices[kind];
        if (error) {
            return Promise.reject(new DOMException('Could not start', error));
        }
        return Promise.resolve(
            kind === 'camera'
                ? canvas.captureStream(10)
                : audio.createMediaStreamDestination().stream,
        );
    };
    // Joined at once, without the setup dialog.
    const setup = loadCallSetup();
    saveCallSetup({ ...setup, remember: true });
    return () => {
        media.getUserMedia = own;
        clearInterval(paint);
        void audio.close();
        saveCallSetup(setup);
    };
}

// The call as the app shows it, from the provider's state.
const Harness = () => {
    const calls = useCalls();
    const active = calls.active;
    if (!active) {
        return (
            <button
                type="button"
                onClick={() => void calls.join('general', 'video')}
            >
                Join
            </button>
        );
    }
    return (
        <CallPanel
            camera={active.camera}
            chat="general"
            deviceProblems={active.deviceProblems}
            encryptedChat={false}
            local={active.local}
            microphone={active.microphone}
            people={[]}
            problem={active.problem}
            startedAt={active.call.started_at}
            video={active.kind === 'video'}
            onLeave={() => void calls.leave()}
            onToggleCamera={calls.toggleCamera}
            onToggleMicrophone={calls.toggleMicrophone}
        />
    );
};

const meta: Meta<typeof Harness> = {
    component: Harness,
    decorators: [
        (Story) => (
            <APIContext.Provider
                value={{
                    ...apiDefault,
                    calendars: calendarsAPI,
                    chats: api,
                    ready: true,
                }}
            >
                <AuthContext.Provider
                    value={{
                        ...authDefault,
                        ready: true,
                        user: { id: ME } as User,
                    }}
                >
                    <WorkspaceContext.Provider
                        value={{
                            ready: true,
                            workspace: { id: 'w1' } as Workspace,
                        }}
                    >
                        <RealtimeContext.Provider
                            value={{
                                ...realtimeDefault,
                                status: 'open',
                                subscribe,
                            }}
                        >
                            <CallsProvider>
                                <Story />
                            </CallsProvider>
                        </RealtimeContext.Provider>
                    </WorkspaceContext.Provider>
                </AuthContext.Provider>
            </APIContext.Provider>
        ),
    ],
    title: 'Hooks/useCalls',
};

export default meta;
type Story = StoryObj<typeof Harness>;

/**
 * The camera held by another app (or stuck after the computer slept): said
 * as busy, naming the camera; the microphone works and isn't blamed.
 */
export const CameraBusy: Story = {
    beforeEach: () =>
        mockDevices({ camera: 'NotReadableError', microphone: null }),
    play: async ({ canvas }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'Join' }));
        await expect(
            await canvas.findByText(/^Your camera can’t start: another app/),
        ).toBeInTheDocument();
        await expect(canvas.queryByText(/microphone/i)).toBeNull();
        await expect(
            canvas.queryByText('No camera was found.'),
        ).not.toBeInTheDocument();
        await expect(
            canvas.getByRole('button', { name: 'Mute the microphone' }),
        ).toBeEnabled();
        // Still offered: turning it on tries again.
        await expect(
            canvas.getByRole('button', { name: 'Turn the camera on' }),
        ).toBeEnabled();
        await userEvent.click(canvas.getByRole('button', { name: 'Leave' }));
    },
};

/** The camera refused (browser or system): blocked, and where to allow it. */
export const CameraDenied: Story = {
    beforeEach: () =>
        mockDevices({ camera: 'NotAllowedError', microphone: null }),
    play: async ({ canvas }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'Join' }));
        await expect(
            await canvas.findByText(
                'Your camera is blocked. Allow it in your browser’s site settings, and in your system’s privacy settings.',
            ),
        ).toBeInTheDocument();
        await userEvent.click(canvas.getByRole('button', { name: 'Leave' }));
    },
};

/** No camera at all: said as such. */
export const NoCamera: Story = {
    beforeEach: () =>
        mockDevices({ camera: 'NotFoundError', microphone: null }),
    play: async ({ canvas }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'Join' }));
        await expect(
            await canvas.findByText('No camera was found.'),
        ).toBeInTheDocument();
        await userEvent.click(canvas.getByRole('button', { name: 'Leave' }));
    },
};

const freed: IDevices = { camera: 'NotReadableError', microphone: null };

/**
 * The camera busy at first, then free: turning it on starts it, in the
 * call, and the message goes. Still busy, it says so again.
 */
export const CameraStartsAgain: Story = {
    beforeEach: () => {
        freed.camera = 'NotReadableError';
        return mockDevices(freed);
    },
    play: async ({ canvas }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'Join' }));
        const turnOn = await canvas.findByRole('button', {
            name: 'Turn the camera on',
        });
        await expect(
            canvas.getByText(/^Your camera can’t start/),
        ).toBeInTheDocument();
        // Still held: still said.
        await userEvent.click(turnOn);
        await expect(
            await canvas.findByText(/^Your camera can’t start/),
        ).toBeInTheDocument();
        // Free now: on, and nothing said.
        freed.camera = null;
        await userEvent.click(turnOn);
        await expect(
            await canvas.findByRole('button', { name: 'Turn the camera off' }),
        ).toBeInTheDocument();
        await waitFor(() =>
            expect(
                canvas.queryByText(/^Your camera can’t start/),
            ).not.toBeInTheDocument(),
        );
        // Still in the call, the microphone as it was.
        await expect(
            canvas.getByRole('button', { name: 'Mute the microphone' }),
        ).toBeEnabled();
        await userEvent.click(canvas.getByRole('button', { name: 'Leave' }));
    },
};

const nothing: IDevices = {
    camera: 'NotFoundError',
    microphone: 'NotReadableError',
};

/**
 * Neither starts: both said, each by name. The microphone, once free,
 * starts from the panel.
 */
export const NeitherStarts: Story = {
    beforeEach: () => {
        nothing.microphone = 'NotReadableError';
        return mockDevices(nothing);
    },
    play: async ({ canvas }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'Join' }));
        await expect(
            await canvas.findByText(
                /^Your microphone can’t start: another app may be using it\..*No camera was found\.$/,
            ),
        ).toBeInTheDocument();
        nothing.microphone = null;
        await userEvent.click(
            canvas.getByRole('button', { name: 'Unmute the microphone' }),
        );
        await expect(
            await canvas.findByRole('button', { name: 'Mute the microphone' }),
        ).toBeInTheDocument();
        await expect(
            canvas.getByText('No camera was found.'),
        ).toBeInTheDocument();
        await userEvent.click(canvas.getByRole('button', { name: 'Leave' }));
    },
};

// An event's call, as its popover starts it.
const EventHarness = () => {
    const { active, end, joinEvent, notice } = useCalls();
    return active ? (
        <button type="button" onClick={() => void end()}>
            End {active.event?.title} {active.chatId}
        </button>
    ) : (
        <>
            <button
                type="button"
                onClick={() =>
                    void joinEvent(
                        {
                            event: 'e1',
                            occurrence: '2026-12-17T09:00:00Z',
                            organizer: true,
                            title: 'Review',
                        },
                        'audio',
                    )
                }
            >
                Start
            </button>
            <output>{notice?.kind === 'ended' && notice.reason}</output>
            <output>{notice?.kind === 'refused' && 'refused'}</output>
        </>
    );
};

/** An event's call: started, ended for everyone, through its event. */
export const EventCall: Story = {
    beforeEach: () => mockDevices({ camera: null, microphone: null }),
    play: async ({ canvas }) => {
        startEvent.mockClear();
        await userEvent.click(canvas.getByRole('button', { name: 'Start' }));
        await userEvent.click(
            await canvas.findByRole('button', { name: 'End Review' }),
        );
        await expect(startEvent).toHaveBeenCalledWith(
            'w1',
            'e1',
            expect.objectContaining({ kind: 'audio' }),
            '2026-12-17T09:00:00Z',
        );
        await expect(endEvent).toHaveBeenCalledWith(
            'w1',
            'e1',
            '2026-12-17T09:00:00Z',
        );
        await canvas.findByRole('button', { name: 'Start' });
    },
    render: () => <EventHarness />,
};

/** Ended by someone else: out of it, and said, even without its server. */
export const EventCallEnded: Story = {
    beforeEach: () => mockDevices({ camera: null, microphone: null }),
    play: async ({ canvas }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'Start' }));
        await canvas.findByRole('button', { name: 'End Review' });
        frames.forEach((tell) =>
            tell({
                data: {
                    data: { call: 'call-1', event: 'e1' },
                    type: 'event.call_ended',
                },
                type: 'calendar.event',
                workspace: 'w1',
            } as IRealtimeFrame),
        );
        await waitFor(
            () => expect(canvas.getByText('event')).toBeInTheDocument(),
            { timeout: 6_000 },
        );
    },
    render: () => <EventHarness />,
};

/** Refused (not open yet, no calls left…): said. */
export const EventCallRefused: Story = {
    beforeEach: () => mockDevices({ camera: null, microphone: null }),
    play: async ({ canvas }) => {
        startEvent.mockRejectedValueOnce(new Error('not open'));
        await userEvent.click(canvas.getByRole('button', { name: 'Start' }));
        await expect(await canvas.findByText('refused')).toBeInTheDocument();
    },
    render: () => <EventHarness />,
};
