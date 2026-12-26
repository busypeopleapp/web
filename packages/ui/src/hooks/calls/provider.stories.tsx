import * as React from 'react';

import type {
    IRealtimeConnection,
    IRealtimeFrame,
} from '@busypeople/lib/realtime/client';
import type {
    CalendarsApi,
    ChatsApi,
    CallsrestCallOutput as Call,
    ChatsChatOutput as Chat,
    WorkspacesApi,
} from '@busypeople/server/client/api';
import { CallPanel } from '@busypeople/ui/components/call-panel';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import AuthContext, { type User } from '@busypeople/ui/hooks/auth/context';
import authDefault from '@busypeople/ui/hooks/auth/default';
import type { ICallRinging } from '@busypeople/ui/hooks/calls/context';
import CallsProvider from '@busypeople/ui/hooks/calls/provider';
import useCalls from '@busypeople/ui/hooks/calls/use';
import ChatsContext from '@busypeople/ui/hooks/chats/context';
import chatsDefault from '@busypeople/ui/hooks/chats/default';
import RealtimeContext from '@busypeople/ui/hooks/realtime/context';
import realtimeDefault from '@busypeople/ui/hooks/realtime/default';
import WorkHoursContext from '@busypeople/ui/hooks/work-hours/context';
import workHoursDefault from '@busypeople/ui/hooks/work-hours/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';
import {
    loadCallSetup,
    saveCallSetup,
} from '@busypeople/ui/lib/call-setup-storage';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, spyOn, userEvent, waitFor } from 'storybook/test';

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
// The calls' routes, watched: none answers the current call by default.
const startChat = fn(() => Promise.resolve({ data: { call } }));
const joinChat = fn((_ws: string, _chat: string, id: string) =>
    Promise.resolve({ data: { call: { ...call, id } } }),
);
const readCurrent = fn((): Promise<{ data: unknown; status: number }> =>
    Promise.reject(Object.assign(new Error('none'), { response: {} })),
);
const declineChat = fn(() => Promise.resolve({ data: {} }));
// The call with its bot, as the API answers an invitation.
const botCall = {
    ...call,
    bots: [{ id: 'b1', name: 'Minutes', state: 'invited', user: 'bot1' }],
    can_invite_bot: false,
    can_remove_bot: true,
};
const inviteChatBot = fn(() =>
    Promise.resolve({ data: { call: botCall, project_hidden: true } }),
);
const removeChatBot = fn(() => Promise.resolve({ data: undefined }));
const api = {
    chatsIdCallsCallIdBotsBotDelete: removeChatBot,
    chatsIdCallsCallIdBotsPost: inviteChatBot,
    chatsIdCallsCallIdDeclinePost: declineChat,
    chatsIdCallsCallIdJoinPost: joinChat,
    chatsIdCallsCallIdLeavePost: () => Promise.resolve({ data: {} }),
    chatsIdCallsCurrentGet: readCurrent,
    chatsIdCallsPost: startChat,
} as unknown as ChatsApi;

// The workspace's members, by id: `someone` is Grace Hopper; `nameless`
// is never answered (its name never comes).
const membersBatchGet = (_ws: string, ids?: string[]) =>
    ids?.includes('nameless')
        ? new Promise(() => undefined)
        : Promise.resolve({
              data: {
                  list: (ids ?? []).map((id) => ({
                      account: 'active',
                      first_name: id === 'someone' ? 'Grace' : 'Ada',
                      is_admin: false,
                      kind: 'person',
                      last_name: id === 'someone' ? 'Hopper' : 'Lovelace',
                      removed: false,
                      since: '2026-01-01T00:00:00Z',
                      user_id: id,
                  })),
              },
          });
const workspacesAPI = {
    workspacesMembersBatchGet: membersBatchGet,
} as unknown as WorkspacesApi;

// The chats the calls ring in: a channel, and a direct chat.
const CHATS = new Map<string, Chat>([
    [
        'general',
        { id: 'general', kind: 'channel', name: 'General' } as unknown as Chat,
    ],
    ['direct', { id: 'direct', kind: 'direct' } as unknown as Chat],
]);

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
const subscribe = (listener: (frame: IRealtimeFrame) => void) => {
    frames.add(listener);
    return () => frames.delete(listener);
};

/** Each time the camera or microphone is asked for. */
const mediaAsked = fn();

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
        mediaAsked();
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
        (Story, { parameters }) => (
            <APIContext.Provider
                value={{
                    ...apiDefault,
                    calendars: calendarsAPI,
                    chats: api,
                    ready: true,
                    workspaces: workspacesAPI,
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
                                onConnected,
                                status: 'open',
                                subscribe,
                            }}
                        >
                            <ChatsContext.Provider
                                value={{ ...chatsDefault, chats: CHATS }}
                            >
                                <CallsProvider
                                    ring={
                                        (parameters as { ring?: boolean }).ring
                                    }
                                >
                                    <Story />
                                </CallsProvider>
                            </ChatsContext.Provider>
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

/** Clears what the calls' routes and the devices were asked. */
function clearCalls() {
    for (const spy of [
        joinChat,
        mediaAsked,
        readCurrent,
        startChat,
        startEvent,
    ]) {
        spy.mockClear();
    }
}

/** The page opened fresh: the chat's call going on, unknown here. */
export const JoinsTheCallGoingOn: Story = {
    beforeEach: () => {
        clearCalls();
        readCurrent.mockImplementationOnce(() =>
            Promise.resolve({
                data: { ...call, id: 'call-9', started_by: 'someone' },
                status: 200,
            }),
        );
        return mockDevices({ camera: null, microphone: null });
    },
    play: async ({ canvas }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'Join' }));
        await canvas.findByRole('button', { name: 'Leave' });
        await expect(readCurrent).toHaveBeenCalledWith('w1', 'general');
        await expect(joinChat).toHaveBeenCalledWith(
            'w1',
            'general',
            'call-9',
            expect.anything(),
        );
        await expect(startChat).not.toHaveBeenCalled();
        await userEvent.click(canvas.getByRole('button', { name: 'Leave' }));
    },
};

/** The page opened fresh, no call going on in the chat: one started. */
export const StartsOneWhenNone: Story = {
    beforeEach: () => {
        clearCalls();
        readCurrent.mockImplementationOnce(() =>
            Promise.resolve({ data: '', status: 204 }),
        );
        return mockDevices({ camera: null, microphone: null });
    },
    play: async ({ canvas }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'Join' }));
        await canvas.findByRole('button', { name: 'Leave' });
        await expect(readCurrent).toHaveBeenCalledWith('w1', 'general');
        await expect(startChat).toHaveBeenCalledWith(
            'w1',
            'general',
            expect.objectContaining({ kind: 'video' }),
        );
        await expect(joinChat).not.toHaveBeenCalled();
        await userEvent.click(canvas.getByRole('button', { name: 'Leave' }));
    },
};

/** Where the platform runs the calls (the desktop's call window). */
const openCall = fn();

const EVENT = {
    event: 'e1',
    occurrence: '2026-12-17T09:00:00Z',
    organizer: true,
    title: 'Review',
};

/** What a page with the calls elsewhere offers. */
const ElsewhereButtons = () => {
    const { active, answer, incoming, join, joinEvent } = useCalls();
    return (
        <>
            <button type="button" onClick={() => void join('general', 'video')}>
                Join
            </button>
            <button
                type="button"
                onClick={() => void joinEvent(EVENT, 'audio')}
            >
                Start
            </button>
            {incoming && (
                <button type="button" onClick={() => void answer('audio')}>
                    Answer
                </button>
            )}
            <output>{active ? 'In a call' : 'No call'}</output>
        </>
    );
};

/** Tells the page of a call ringing for the user in `general`. */
function ring() {
    const ringing = {
        ...call,
        id: 'call-2',
        participants: [],
        ring: true,
        started_by: 'someone',
    };
    frames.forEach((tell) =>
        tell({
            chat: 'general',
            data: { data: ringing, type: 'call.started' },
            type: 'chat.event',
            workspace: 'w1',
        } as IRealtimeFrame),
    );
}

/**
 * The calls run elsewhere: joining, starting an event's and answering go
 * there; nothing opened nor asked of the server here, and the call ringing
 * rings no more here.
 */
export const CallsRunElsewhere: Story = {
    beforeEach: () => {
        clearCalls();
        openCall.mockClear();
        return mockDevices({ camera: null, microphone: null });
    },
    play: async ({ canvas }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'Join' }));
        await expect(openCall).toHaveBeenLastCalledWith({
            chat: 'general',
            kind: 'video',
        });

        await userEvent.click(canvas.getByRole('button', { name: 'Start' }));
        await expect(openCall).toHaveBeenLastCalledWith({
            event: EVENT,
            kind: 'audio',
        });

        ring();
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Answer' }),
        );
        await expect(openCall).toHaveBeenLastCalledWith({
            answer: 'call-2',
            chat: 'general',
            kind: 'audio',
        });
        // Rings no more here, even told again.
        await waitFor(() =>
            expect(
                canvas.queryByRole('button', { name: 'Answer' }),
            ).not.toBeInTheDocument(),
        );
        ring();
        await new Promise((resolve) => setTimeout(resolve, 100));
        await expect(
            canvas.queryByRole('button', { name: 'Answer' }),
        ).not.toBeInTheDocument();

        await expect(openCall).toHaveBeenCalledTimes(3);
        await expect(canvas.getByText('No call')).toBeInTheDocument();
        await expect(mediaAsked).not.toHaveBeenCalled();
        for (const route of [joinChat, readCurrent, startChat, startEvent]) {
            await expect(route).not.toHaveBeenCalled();
        }
    },
    render: () => (
        <CallsProvider openCall={openCall}>
            <ElsewhereButtons />
        </CallsProvider>
    ),
};

/** What rings here: the call ringing, if any. */
const Ringing = () => {
    const { dismiss, incoming } = useCalls();
    return incoming ? (
        <button type="button" onClick={dismiss}>
            Ringing {incoming.id}
        </button>
    ) : (
        <output>Not ringing</output>
    );
};

/** By default, a call ringing for the user rings here: heard, and shown. */
export const Rings: Story = {
    play: async ({ canvas }) => {
        const tones = spyOn(AudioContext.prototype, 'createOscillator');
        try {
            ring();
            const ringing = await canvas.findByRole('button', {
                name: 'Ringing call-2',
            });
            await waitFor(() => expect(tones).toHaveBeenCalled());
            await userEvent.click(ringing);
        } finally {
            tones.mockRestore();
        }
    },
    render: () => <Ringing />,
};

/**
 * Not ringing here (the desktop's call window): a call ringing for the
 * user plays no ringtone, blinks no title, and isn't `incoming`.
 */
export const DoesNotRing: Story = {
    parameters: { ring: false },
    play: async ({ canvas }) => {
        const tones = spyOn(AudioContext.prototype, 'createOscillator');
        const title = document.title;
        try {
            ring();
            // Past a blink of the title.
            await new Promise((resolve) => setTimeout(resolve, 1_500));
            await expect(canvas.getByText('Not ringing')).toBeInTheDocument();
            await expect(tones).not.toHaveBeenCalled();
            await expect(document.title).toBe(title);
        } finally {
            tones.mockRestore();
        }
    },
    render: () => <Ringing />,
};

/** The platform told of the calls ringing. */
const ringingTold = fn();

/** A call ringing for the user in `general`, as frames tell it. */
const RINGING = {
    ...call,
    id: 'call-2',
    participants: [],
    ring: true,
    started_by: 'someone',
} as unknown as Call;

/** Tells the page of a call event in `general` (or `chat`). */
function tell(type: string, data: Call, chat = 'general') {
    frames.forEach((listener) =>
        listener({
            chat,
            data: { data, type },
            type: 'chat.event',
            workspace: 'w1',
        } as IRealtimeFrame),
    );
}

/** Someone in the call (`left`: gone since). */
const inCall = (user: string) => ({
    device: `${user}-device`,
    joined_at: new Date().toISOString(),
    user,
});

/** What the incoming-call dialog offers, and whether one rings. */
const RingingButtons = () => {
    const { active, answer, decline, dismiss, incoming, leave } = useCalls();
    return (
        <>
            {incoming && (
                <>
                    <button type="button" onClick={() => void answer('audio')}>
                        Answer
                    </button>
                    <button type="button" onClick={() => void decline()}>
                        Decline
                    </button>
                    <button type="button" onClick={dismiss}>
                        Dismiss
                    </button>
                </>
            )}
            {active && (
                <button type="button" onClick={() => void leave()}>
                    Hang up
                </button>
            )}
            <output>{incoming ? `Ringing ${incoming.id}` : 'Quiet'}</output>
        </>
    );
};

/** A page telling its platform of the calls ringing, until closed. */
function RingingPage({ ring = true }: { ring?: boolean }) {
    const [open, setOpen] = React.useState(true);
    return (
        <>
            <button type="button" onClick={() => setOpen(false)}>
                Close
            </button>
            {open && (
                <CallsProvider ring={ring} ringing={ringingTold}>
                    <RingingButtons />
                </CallsProvider>
            )}
        </>
    );
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Each story starts with nobody told. */
const clearRinging = () => {
    ringingTold.mockClear();
    declineChat.mockClear();
    joinChat.mockClear();
    return mockDevices({ camera: null, microphone: null });
};

/** The call ringing `RINGING`, as the platform is told of it. */
const TOLD_RINGING = {
    answer: expect.any(Function),
    body: 'Incoming video call',
    chat: 'general',
    decline: expect.any(Function),
    id: 'call-2',
    kind: 'video',
    title: 'Grace Hopper in General',
};

/** The last call the platform was told of. */
const lastTold = () => ringingTold.mock.lastCall?.[0] as ICallRinging;

/**
 * A call starting to ring: the platform told once, with its chat, id and
 * kind, who calls and what it is, as the dialog words them; the same call
 * updated (someone joins) tells it nothing more.
 */
export const RingingToldOnce: Story = {
    beforeEach: clearRinging,
    play: async ({ canvas }) => {
        await expect(ringingTold).not.toHaveBeenCalled();
        tell('call.started', RINGING);
        await canvas.findByText('Ringing call-2');
        await waitFor(() => expect(ringingTold).toHaveBeenCalledOnce());
        await expect(ringingTold).toHaveBeenCalledWith(TOLD_RINGING);
        tell('call.updated', {
            ...RINGING,
            participants: [inCall('someone-else')],
        } as unknown as Call);
        await pause(100);
        await expect(canvas.getByText('Ringing call-2')).toBeInTheDocument();
        await expect(ringingTold).toHaveBeenCalledOnce();
    },
    render: () => <RingingPage />,
};

/** Rings, then stops some way: told `null`, once. */
async function stopsOnce(
    canvas: { findByText: (text: string) => Promise<HTMLElement> },
    stop: () => Promise<void> | void,
) {
    tell('call.started', RINGING);
    await canvas.findByText('Ringing call-2');
    await waitFor(() => expect(ringingTold).toHaveBeenCalledOnce());
    await stop();
    await canvas.findByText('Quiet');
    await waitFor(() => expect(ringingTold).toHaveBeenLastCalledWith(null));
    await pause(100);
    await expect(ringingTold).toHaveBeenCalledTimes(2);
}

/** Declined: told `null`, once. */
export const RingingStopsWhenDeclined: Story = {
    beforeEach: clearRinging,
    play: async ({ canvas }) =>
        stopsOnce(canvas, () =>
            userEvent.click(canvas.getByRole('button', { name: 'Decline' })),
        ),
    render: () => <RingingPage />,
};

/** Answered here: told `null`, once. */
export const RingingStopsWhenAnswered: Story = {
    beforeEach: clearRinging,
    play: async ({ canvas }) => {
        await stopsOnce(canvas, () =>
            userEvent.click(canvas.getByRole('button', { name: 'Answer' })),
        );
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Hang up' }),
        );
    },
    render: () => <RingingPage />,
};

/** The call ended: told `null`, once. */
export const RingingStopsWhenEnded: Story = {
    beforeEach: clearRinging,
    play: async ({ canvas }) =>
        stopsOnce(canvas, () =>
            tell('call.ended', {
                ...RINGING,
                ended_at: new Date().toISOString(),
            } as unknown as Call),
        ),
    render: () => <RingingPage />,
};

/** Answered on another of the user's devices: told `null`, once. */
export const RingingStopsWhenAnsweredElsewhere: Story = {
    beforeEach: clearRinging,
    play: async ({ canvas }) =>
        stopsOnce(canvas, () =>
            tell('call.updated', {
                ...RINGING,
                participants: [inCall(ME)],
            } as unknown as Call),
        ),
    render: () => <RingingPage />,
};

/** Another call ringing after the first stopped: told of it. */
export const SecondCallTold: Story = {
    beforeEach: clearRinging,
    play: async ({ canvas }) => {
        await stopsOnce(canvas, () =>
            userEvent.click(canvas.getByRole('button', { name: 'Dismiss' })),
        );
        tell('call.started', { ...RINGING, id: 'call-3' } as unknown as Call);
        await canvas.findByText('Ringing call-3');
        await waitFor(() =>
            expect(ringingTold).toHaveBeenLastCalledWith({
                ...TOLD_RINGING,
                id: 'call-3',
            }),
        );
        await expect(ringingTold.mock.calls).toEqual([
            [TOLD_RINGING],
            [null],
            [{ ...TOLD_RINGING, id: 'call-3' }],
        ]);
    },
    render: () => <RingingPage />,
};

/** Not ringing here (`ring={false}`): the platform never told. */
export const RingingNeverToldWithoutRinging: Story = {
    beforeEach: clearRinging,
    play: async ({ canvas }) => {
        tell('call.started', RINGING);
        await pause(300);
        await expect(canvas.getByText('Quiet')).toBeInTheDocument();
        await expect(ringingTold).not.toHaveBeenCalled();
    },
    render: () => <RingingPage ring={false} />,
};

/** The page gone while a call rings: told `null`. */
export const RingingStopsWhenGone: Story = {
    beforeEach: clearRinging,
    play: async ({ canvas }) => {
        tell('call.started', RINGING);
        await canvas.findByText('Ringing call-2');
        await waitFor(() => expect(ringingTold).toHaveBeenCalledOnce());
        await userEvent.click(canvas.getByRole('button', { name: 'Close' }));
        await waitFor(() => expect(ringingTold).toHaveBeenLastCalledWith(null));
        await expect(ringingTold).toHaveBeenCalledTimes(2);
    },
    render: () => <RingingPage />,
};

/**
 * Answered from the platform (the desktop's notification): with the call's
 * own kind, as the dialog's main button; told `null` after.
 */
export const RingingAnsweredFromPlatform: Story = {
    beforeEach: clearRinging,
    play: async ({ canvas }) => {
        await stopsOnce(canvas, () => lastTold().answer!());
        await expect(joinChat).toHaveBeenCalledWith(
            'w1',
            'general',
            'call-2',
            expect.anything(),
        );
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Hang up' }),
        );
    },
    render: () => <RingingPage />,
};

/**
 * Declined from the platform: declined as the dialog's Decline, told `null`
 * after. Answering it then does nothing: it rings no more.
 */
export const RingingDeclinedFromPlatform: Story = {
    beforeEach: clearRinging,
    play: async ({ canvas }) => {
        let told: ICallRinging | undefined;
        await stopsOnce(canvas, () => {
            told = lastTold();
            return told.decline();
        });
        await expect(declineChat).toHaveBeenCalledWith(
            'w1',
            'general',
            'call-2',
        );
        await told!.answer!();
        await pause(100);
        await expect(joinChat).not.toHaveBeenCalled();
        await expect(canvas.getByText('Quiet')).toBeInTheDocument();
    },
    render: () => <RingingPage />,
};

/**
 * An audio call in a direct chat: worded as such, the caller named once
 * (the chat is named after them).
 */
export const RingingAudioInDirectChat: Story = {
    beforeEach: clearRinging,
    play: async ({ canvas }) => {
        tell(
            'call.started',
            { ...RINGING, chat: 'direct', kind: 'audio' } as unknown as Call,
            'direct',
        );
        await canvas.findByText('Ringing call-2');
        await waitFor(() => expect(ringingTold).toHaveBeenCalledOnce());
        await expect(ringingTold).toHaveBeenCalledWith({
            ...TOLD_RINGING,
            body: 'Incoming call',
            chat: 'direct',
            kind: 'audio',
            title: 'Grace Hopper',
        });
        await userEvent.click(canvas.getByRole('button', { name: 'Dismiss' }));
    },
    render: () => <RingingPage />,
};

/**
 * The caller's name not coming: told after a few seconds, with "Someone",
 * and only once.
 */
export const RingingToldWithoutTheName: Story = {
    beforeEach: clearRinging,
    play: async ({ canvas }) => {
        tell('call.started', {
            ...RINGING,
            started_by: 'nameless',
        } as unknown as Call);
        await canvas.findByText('Ringing call-2');
        await pause(1_000);
        await expect(ringingTold).not.toHaveBeenCalled();
        await waitFor(() => expect(ringingTold).toHaveBeenCalledOnce(), {
            timeout: 4_000,
        });
        await expect(ringingTold).toHaveBeenCalledWith({
            ...TOLD_RINGING,
            title: 'Someone in General',
        });
        await pause(200);
        await expect(ringingTold).toHaveBeenCalledOnce();
        await userEvent.click(canvas.getByRole('button', { name: 'Dismiss' }));
    },
    render: () => <RingingPage />,
};

/**
 * Outside working hours, calls closed: told without `answer` (the dialog
 * offers none either), declining still offered.
 */
export const RingingWithoutAnswerOutsideWorkHours: Story = {
    beforeEach: clearRinging,
    play: async ({ canvas }) => {
        await stopsOnce(canvas, () => {
            const told = lastTold();
            expect(told).not.toHaveProperty('answer');
            expect(told).toEqual({ ...TOLD_RINGING, answer: undefined });
            return told.decline();
        });
        await expect(declineChat).toHaveBeenCalledWith(
            'w1',
            'general',
            'call-2',
        );
    },
    render: () => (
        <WorkHoursContext.Provider
            value={{
                ...workHoursDefault,
                restricted: { ...workHoursDefault.restricted, calls: true },
            }}
        >
            <RingingPage />
        </WorkHoursContext.Provider>
    ),
};

/** A read-only workspace: told without `answer`. */
export const RingingWithoutAnswerInReadOnlyWorkspace: Story = {
    beforeEach: clearRinging,
    play: async ({ canvas }) => {
        tell('call.started', RINGING);
        await canvas.findByText('Ringing call-2');
        await waitFor(() => expect(ringingTold).toHaveBeenCalledOnce());
        await expect(lastTold()).not.toHaveProperty('answer');
        await expect(typeof lastTold().decline).toBe('function');
        await userEvent.click(canvas.getByRole('button', { name: 'Dismiss' }));
    },
    render: () => (
        <WorkspaceContext.Provider
            value={{
                ready: true,
                state: 'read_only',
                workspace: { id: 'w1' } as Workspace,
            }}
        >
            <RingingPage />
        </WorkspaceContext.Provider>
    ),
};

/** The calls going on and ringing, as the provider has them. */
const KnownCalls = () => {
    const { incoming, ongoing } = useCalls();
    return (
        <div>
            <span data-testid="ongoing">{[...ongoing.keys()].join(',')}</span>
            <span data-testid="incoming">{incoming?.id ?? 'none'}</span>
        </div>
    );
};

/**
 * A call that ended while the socket was cut: its end never comes, so it is
 * read again, and rings no more. A failed read leaves it as it is.
 */
export const EndedWhileAway: Story = {
    play: async ({ canvas }) => {
        for (const listener of frames) {
            listener({
                chat: 'direct',
                data: {
                    data: {
                        ...call,
                        chat: 'direct',
                        id: 'call-away',
                        ring: true,
                        started_by: 'someone',
                    },
                    type: 'call.started',
                },
                type: 'chat.event',
                workspace: 'w1',
            });
        }
        await waitFor(() =>
            expect(canvas.getByTestId('ongoing')).toHaveTextContent('direct'),
        );
        await expect(canvas.getByTestId('incoming')).toHaveTextContent(
            'call-away',
        );
        readCurrent.mockClear();
        reconnect(false);
        await waitFor(() => expect(readCurrent).toHaveBeenCalledTimes(1));
        await expect(canvas.getByTestId('ongoing')).toHaveTextContent('direct');
        readCurrent.mockResolvedValueOnce({ data: null, status: 204 });
        reconnect(false);
        await waitFor(() =>
            expect(canvas.getByTestId('ongoing').textContent).toBe(''),
        );
        await waitFor(() =>
            expect(canvas.getByTestId('incoming')).toHaveTextContent('none'),
        );
    },
    render: () => <KnownCalls />,
};

/** What is known of a chat's call and its bot, by someone out of it. */
const OutsideHarness = () => {
    const calls = useCalls();
    const known = calls.ongoing.get('general');
    const [hidden, setHidden] = React.useState(false);
    return (
        <>
            <p>
                {known?.bots?.length ?? 0} bot, remove:{' '}
                {String(!!known?.can_remove_bot)}, invite:{' '}
                {String(!!known?.can_invite_bot)}, hidden: {String(hidden)}
            </p>
            <button
                type="button"
                onClick={() =>
                    void calls
                        .inviteBot({ chatId: 'general' }, 'call-1', {
                            bot: 'bot1',
                            project: 'p1',
                        })
                        .then((r) => setHidden(r.projectHidden))
                }
            >
                Invite
            </button>
            <button
                type="button"
                onClick={() =>
                    void calls.removeBot({ chatId: 'general' }, 'call-1', 'b1')
                }
            >
                Remove
            </button>
        </>
    );
};

/**
 * Inviting a bot to a chat's call and removing it, without being in the
 * call: what the user may do next comes from the API at once, no event
 * needed. A bot gone meanwhile is as good as removed.
 */
export const BotFromOutside: Story = {
    beforeEach: () => {
        inviteChatBot.mockClear();
        removeChatBot.mockClear();
        return () => readCurrent.mockReset();
    },
    play: async ({ canvas }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'Invite' }));
        await expect(
            await canvas.findByText(
                '1 bot, remove: true, invite: false, hidden: true',
            ),
        ).toBeVisible();
        await expect(inviteChatBot).toHaveBeenCalledWith(
            'w1',
            'general',
            'call-1',
            { bot: 'bot1', project: 'p1' },
        );
        readCurrent.mockResolvedValue({
            data: { ...call, bots: [], can_invite_bot: true },
            status: 200,
        });
        removeChatBot.mockRejectedValueOnce(
            Object.assign(new Error('gone'), {
                isAxiosError: true,
                response: {
                    data: { message: 'gone', type: 'NotFound' },
                    status: 404,
                },
            }),
        );
        await userEvent.click(canvas.getByRole('button', { name: 'Remove' }));
        await expect(
            await canvas.findByText(/^0 bot, remove: false, invite: true/),
        ).toBeVisible();
        await expect(removeChatBot).toHaveBeenCalledWith(
            'w1',
            'general',
            'call-1',
            'b1',
        );
    },
    render: () => <OutsideHarness />,
};
