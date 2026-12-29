import * as React from 'react';

import type {
    CallsrestCallAccessOutput as CallAccess,
    CallsrestCallBotOutput as CallBot,
    CallsrestCallOutput as Call,
    CallsrestConsentOutput as Consent,
} from '@busypeople/server/client/api';
import { CallView } from '@busypeople/ui/components/call-view';
import useCallSession, {
    type ICallBotsTransport,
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

/** A frame of the media server's protocol. */
type Frame = Record<string, unknown> & { type: string };

/** A media server that answers what the stories tell it, and closes. */
class FakeSocket {
    static readonly CLOSED = 3;
    static readonly OPEN = 1;
    onclose: ((e: { code: number; reason: string }) => void) | null = null;
    onmessage: ((e: { data: string }) => void) | null = null;
    onopen: (() => void) | null = null;
    readyState = 0;
    /** What this tab sent it. */
    readonly sent: Frame[] = [];

    constructor() {
        sockets.push(this);
    }

    close() {
        this.readyState = FakeSocket.CLOSED;
    }

    receive(frame: Frame) {
        this.onmessage?.({ data: JSON.stringify(frame) });
    }

    send(data: string) {
        this.sent.push(JSON.parse(data) as Frame);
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
const readCall = fn<ICallBotsTransport<ITarget>['read']>();
const readConsents = fn<ICallBotsTransport<ITarget>['consents']>();
const answerBot = fn<ICallBotsTransport<ITarget>['answer']>();
const transport: ICallTransport<ITarget> = {
    bots: {
        answer: answerBot,
        consents: readConsents,
        isGone: (err) => err === 'gone',
        read: readCall,
    },
    join,
    leave,
};

const Harness = ({
    bots,
    expiresIn,
    kind = 'audio',
}: {
    /** The call's bots as it's joined; absent: an older server. */
    bots?: CallBot[];
    /** How long its first token lasts, if not an hour. */
    expiresIn?: number;
    kind?: 'audio' | 'video';
}) => {
    const session = useCallSession<ITarget>({
        me: 'me',
        ready: true,
        storageKey: KEY,
        transport,
    });
    const enter = async () => {
        const prepared = await session.prepare(kind, false);
        if (prepared) {
            const first = {
                ...access,
                call: bots ? { ...call, bots } : call,
                sfu: {
                    ...access.sfu,
                    refuse_audio: !!bots,
                    ...(expiresIn
                        ? {
                              expires_at: new Date(
                                  Date.now() + expiresIn,
                              ).toISOString(),
                          }
                        : {}),
                },
            } as CallAccess;
            session.enter({ event: 'e1' }, kind, first, prepared);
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
        readCall.mockReset().mockResolvedValue(call);
        readConsents.mockReset().mockResolvedValue([]);
        answerBot.mockReset();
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
    const socket = sockets.at(-1);
    socket?.close();
    socket?.onclose?.({ code, reason });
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

/** The API's refusal when no media server can carry a call. */
const noMediaServer = () =>
    Object.assign(new Error('unavailable'), {
        isAxiosError: true,
        response: {
            data: { message: 'No media server', type: 'NoMediaServer' },
            status: 503,
        },
    });

/** No media server left to come back on: out and said, not tried for ever. */
export const RejoinWithoutServer: Story = {
    play: async ({ canvas }) => {
        join.mockRejectedValue(noMediaServer());
        await userEvent.click(canvas.getByRole('button', { name: 'Enter' }));
        await closeWith(4401);
        await expect(
            await canvas.findByText('{"kind":"no_server"}'),
        ).toBeInTheDocument();
        await expect(canvas.queryByRole('region', { name: 'Call' })).toBeNull();
        await expect(join).toHaveBeenCalledTimes(1);
    },
};

/** A token that couldn't be refreshed is asked for again, still in the call. */
export const RefreshRetried: Story = {
    args: { expiresIn: 60_000 },
    play: async ({ canvas }) => {
        join.mockRejectedValueOnce(noMediaServer());
        await userEvent.click(canvas.getByRole('button', { name: 'Enter' }));
        await waitFor(() => expect(join).toHaveBeenCalledTimes(2), {
            timeout: 3_000,
        });
        await expect(
            canvas.getByRole('region', { name: 'Call' }),
        ).toBeInTheDocument();
        await expect(canvas.getByText('null')).toBeInTheDocument();
        // The fresh one lasts: nothing more is asked.
        await new Promise((resolve) => setTimeout(resolve, 1_500));
        await expect(join).toHaveBeenCalledTimes(2);
    },
};

/** The room's server lets this tab in, with who is there already. */
const letIn = async (nth: number, participants: unknown[] = []) => {
    await waitFor(() => expect(sockets).toHaveLength(nth), { timeout: 6_000 });
    const socket = sockets[nth - 1];
    socket.readyState = FakeSocket.OPEN;
    socket.onopen?.();
    const [first] = socket.sent;
    await expect(first.type).toBe('join');
    socket.receive({ participants, re: first.id, type: 'joined' });
    return socket;
};

/** Which sources a session was told are off. */
const mutesOf = (socket: FakeSocket) =>
    Object.fromEntries(
        socket.sent
            .filter((f) => f.type === 'mute')
            .map((f) => [f.source, f.muted]),
    );

/** The video sections offered with a track: the camera, the screen. */
const videosOf = (socket: FakeSocket) => {
    const offer = socket.sent.filter((f) => f.type === 'publish_offer').at(-1);
    return String(offer?.sdp ?? '')
        .split('\r\nm=')
        .filter((m) => m.startsWith('video') && m.includes('a=msid:')).length;
};

/**
 * The media server's side of what this tab receives from Ada: two video
 * sections, offered again with other sources, as it reuses those of
 * someone who left. A browser keeps the first track id of each.
 */
const forwards = (socket: FakeSocket) => {
    const pc = new RTCPeerConnection();
    const sections = [
        pc.addTransceiver('video', { direction: 'sendonly' }),
        pc.addTransceiver('video', { direction: 'sendonly' }),
    ];
    const offer = async (sources: ('screen' | 'video')[]) => {
        sections.forEach((section, at) => {
            section.direction = sources[at] ? 'sendonly' : 'inactive';
        });
        await pc.setLocalDescription(await pc.createOffer());
        // Without a track to send, the browser names none: named here.
        const [head, ...media] = pc.localDescription!.sdp.split('\r\nm=');
        const sdp = media.map((section, at) => {
            const bare = section.replace(/\r\na=(msid|ssrc)[^\r]*/g, '');
            return sources[at]
                ? `${bare.trimEnd()}\r\na=msid:ada/d1 ${sources[at]}`
                : bare.trimEnd();
        });
        const answers = () =>
            socket.sent.filter((f) => f.type === 'subscribe_answer');
        const before = answers().length;
        socket.receive({
            sdp: `${[head, ...sdp].join('\r\nm=')}\r\n`,
            type: 'subscribe_offer',
        });
        await waitFor(() => expect(answers()).toHaveLength(before + 1));
        await pc.setRemoteDescription({
            sdp: String(answers().at(-1)?.sdp),
            type: 'answer',
        });
    };
    return { close: () => pc.close(), offer };
};

/** The browser's id of the video a tile shows. */
const shownIn = (tile: HTMLElement) => {
    const stream = tile.querySelector('video')?.srcObject;
    return (stream as MediaStream | null)?.getVideoTracks()[0]?.id;
};

/** A microphone, a camera and a screen to share. */
const withDevices = () => {
    const media = navigator.mediaDevices;
    const getDisplayMedia = media.getDisplayMedia.bind(media);
    const audio = new AudioContext();
    const picture = () => {
        const canvas = document.createElement('canvas');
        canvas.getContext('2d')?.fillRect(0, 0, 1, 1);
        return canvas.captureStream(5);
    };
    // The meta's `beforeEach` puts the browser's own back.
    media.getUserMedia = (wanted) =>
        Promise.resolve(
            wanted?.video
                ? picture()
                : audio.createMediaStreamDestination().stream,
        );
    const share = fn(() => Promise.resolve(picture()));
    media.getDisplayMedia = share;
    screenPrompt = share;
    return () => {
        media.getDisplayMedia = getDisplayMedia;
        void audio.close();
    };
};
let screenPrompt = fn(() => Promise.resolve(new MediaStream()));

/**
 * Its token refused while sharing a screen, muted: back in with the same
 * screen, unasked, and still muted for the others.
 */
export const KeepsScreenAndMute: Story = {
    args: { kind: 'video' },
    beforeEach: withDevices,
    play: async ({ canvas }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'Enter' }));
        const first = await letIn(1);
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Share your screen' }),
        );
        await userEvent.click(
            canvas.getByRole('button', { name: 'Mute the microphone' }),
        );
        await waitFor(() => expect(videosOf(first)).toBe(2));
        await expect(mutesOf(first)).toEqual({
            audio: true,
            screen: false,
            video: false,
        });

        await closeWith(4401);
        await expect(
            await canvas.findByText('Reconnecting…'),
        ).toBeInTheDocument();
        // Turned off while away: told once back.
        await userEvent.click(
            canvas.getByRole('button', { name: 'Turn the camera off' }),
        );
        const second = await letIn(2);
        await waitFor(() => expect(videosOf(second)).toBe(2));
        await expect(mutesOf(second)).toEqual({
            audio: true,
            screen: false,
            video: true,
        });
        await expect(screenPrompt).toHaveBeenCalledTimes(1);
        await expect(
            canvas.getByRole('button', { name: 'Stop sharing your screen' }),
        ).toBeInTheDocument();
        await userEvent.click(canvas.getByRole('button', { name: 'Leave' }));
    },
};

/** Someone else shares by the time it is back: theirs stays. */
export const ScreenTakenWhileAway: Story = {
    args: { kind: 'video' },
    beforeEach: withDevices,
    play: async ({ canvas }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'Enter' }));
        await letIn(1);
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Share your screen' }),
        );
        await canvas.findByRole('button', { name: 'Stop sharing your screen' });

        await closeWith(4401);
        const second = await letIn(2, [
            {
                device: 'd1',
                tracks: [{ muted: false, source: 'screen' }],
                user: 'ada',
            },
        ]);
        await expect(
            await canvas.findByRole('button', { name: 'Share your screen' }),
        ).toBeInTheDocument();
        await waitFor(() => expect(videosOf(second)).toBe(1));
        await expect(mutesOf(second).screen).toBe(true);
        await userEvent.click(canvas.getByRole('button', { name: 'Leave' }));
    },
};

/**
 * Muted during a short cut: `join` is still the first frame (the server
 * refuses any other), then the mute.
 */
export const MutedWhileReconnecting: Story = {
    args: { kind: 'video' },
    beforeEach: withDevices,
    play: async ({ canvas }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'Enter' }));
        await letIn(1);
        await closeWith(1006);
        await userEvent.click(
            canvas.getByRole('button', { name: 'Mute the microphone' }),
        );
        const second = await letIn(2);
        await expect(join).not.toHaveBeenCalled();
        await expect(mutesOf(second).audio).toBe(true);
        await userEvent.click(canvas.getByRole('button', { name: 'Leave' }));
    },
};

/** A microphone that only started during the call: sent after a cut too. */
export const LateMicrophoneAfterACut: Story = {
    play: async ({ canvas }) => {
        // The microphone's section, with a track of this tab's stream.
        const sendsAudio = (socket: FakeSocket) =>
            socket.sent.some(
                (f) =>
                    f.type === 'publish_offer' &&
                    /a=msid:[^-\s]/.test(String(f.sdp)),
            );
        await userEvent.click(canvas.getByRole('button', { name: 'Enter' }));
        const first = await letIn(1);
        await waitFor(() =>
            expect(first.sent.some((f) => f.type === 'publish_offer')).toBe(
                true,
            ),
        );
        await expect(sendsAudio(first)).toBe(false);

        // Free again: the meta's `beforeEach` puts the browser's own back.
        const audio = new AudioContext();
        navigator.mediaDevices.getUserMedia = () =>
            Promise.resolve(audio.createMediaStreamDestination().stream);
        await userEvent.click(
            canvas.getByRole('button', { name: 'Unmute the microphone' }),
        );
        await canvas.findByRole('button', { name: 'Mute the microphone' });
        await closeWith(1006);
        const second = await letIn(2);
        await waitFor(() => expect(sendsAudio(second)).toBe(true));
        await userEvent.click(canvas.getByRole('button', { name: 'Leave' }));
        void audio.close();
    },
};

/** Back in: the quality of each camera is asked again. */
export const AsksQualityAgain: Story = {
    play: async ({ canvas }) => {
        // Ada's camera, as the server forwards it.
        const ada = new RTCPeerConnection();
        const stream = new MediaStream();
        ada.addTransceiver('video', {
            direction: 'sendonly',
            streams: [stream],
        });
        const { sdp = '' } = await ada.createOffer();
        ada.close();
        const offer = {
            sdp: sdp.replaceAll(stream.id, 'ada/d1'),
            type: 'subscribe_offer',
        };
        const asked = (socket: FakeSocket) =>
            socket.sent.filter((f) => f.type === 'layer');
        const there = [{ device: 'd1', user: 'ada' }];

        await userEvent.click(canvas.getByRole('button', { name: 'Enter' }));
        const first = await letIn(1, there);
        first.receive(offer);
        await waitFor(() => expect(asked(first)).toHaveLength(1));
        await closeWith(4401);
        const second = await letIn(2, there);
        second.receive(offer);
        await waitFor(() => expect(asked(second)).toHaveLength(1));
        await expect(asked(second)[0]).toMatchObject({
            device: 'd1',
            quality: 'high',
            user: 'ada',
        });
        await userEvent.click(canvas.getByRole('button', { name: 'Leave' }));
    },
};

/** Its token refused each time: a few tries, then out, and said. */
export const GivesUpWhenRefused: Story = {
    play: async ({ canvas }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'Enter' }));
        for (let nth = 1; nth <= 6; nth++) {
            await waitFor(() => expect(sockets).toHaveLength(nth), {
                timeout: 6_000,
            });
            await closeWith(4401);
        }
        await expect(
            await canvas.findByText('{"kind":"lost"}'),
        ).toBeInTheDocument();
        await expect(join).toHaveBeenCalledTimes(5);
        await expect(leave).toHaveBeenCalledTimes(1);
        await expect(sockets).toHaveLength(6);
        await expect(canvas.queryByRole('region', { name: 'Call' })).toBeNull();
    },
};

/**
 * Someone back in the call, their screen now where their camera was, and
 * the other way round: each still shown in its own tile.
 */
export const SourcesSwapped: Story = {
    args: { kind: 'video' },
    play: async ({ canvas }) => {
        const ada = { device: 'd1', user: 'ada' };
        await userEvent.click(canvas.getByRole('button', { name: 'Enter' }));
        const socket = await letIn(1, [{ ...ada, tracks: [] }]);
        const sfu = forwards(socket);
        try {
            await sfu.offer(['video', 'screen']);
            const screen = () =>
                canvas.findByRole('button', { name: 'Ada’s screen' });
            const camera = () => canvas.findByRole('button', { name: 'Ada' });
            await expect(shownIn(await screen())).toBe('screen');
            await expect(shownIn(await camera())).toBe('video');
            // Away for too long, then back.
            socket.receive({ ...ada, type: 'participant_left' });
            await sfu.offer([]);
            socket.receive({ ...ada, type: 'participant_joined' });
            await sfu.offer(['screen', 'video']);
            // The sections are the same two, by their first ids.
            await expect(shownIn(await screen())).toBe('video');
            await expect(shownIn(await camera())).toBe('screen');
        } finally {
            sfu.close();
        }
    },
};

/** Left while waiting for the next try: nothing more is asked. */
export const LeftWhileWaiting: Story = {
    play: async ({ canvas }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'Enter' }));
        await closeWith(4401);
        await waitFor(() => expect(sockets).toHaveLength(2));
        await closeWith(4401);
        await userEvent.click(canvas.getByRole('button', { name: 'Leave' }));
        // Past the second try's wait.
        await new Promise((resolve) => setTimeout(resolve, 800));
        await expect(join).toHaveBeenCalledTimes(1);
        await expect(sockets).toHaveLength(2);
        await expect(canvas.getByText('null')).toBeInTheDocument();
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

const MINUTES: CallBot = {
    id: 'b1',
    integration: 'i1',
    invited_at: '',
    invited_by: { name: 'Ada', user: 'ada' },
    name: 'Minutes',
    state: 'listening',
    user: 'u1',
};

const withBots = (...bots: CallBot[]): Call => ({ ...call, bots });

const minutesAsks = (
    answer: Consent['answer'],
    number: number,
    ...heard: string[]
): Consent => ({
    answer,
    answer_number: number,
    bot: 'b1',
    heard: heard.map((user) => ({ external: false, user })),
    privacy_url: { locale: 'en_US', url: 'https://minutes.example.com/' },
    reason: { locale: 'en_US', text: 'I write the minutes.' },
});

/** The last refusal the media server was sent. */
const lastRefusal = (socket: FakeSocket) =>
    socket.sent.filter((f) => f.type === 'refuse_audio').at(-1);

/**
 * A bot comes while in the call: only the media server says so. The
 * request shows, once for several frames, and the bot is nobody: no tile.
 */
export const BotJoins: Story = {
    args: { bots: [] },
    play: async ({ canvas }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'Enter' }));
        const socket = await letIn(1);
        await waitFor(() => expect(readCall).toHaveBeenCalled());
        await new Promise((resolve) => setTimeout(resolve, 400));
        readCall.mockClear().mockResolvedValue(withBots(MINUTES));
        readConsents.mockResolvedValue([minutesAsks(null, 0)]);
        const changed = { bot: 'b1', call: 'call-1', type: 'bots_changed' };
        socket.receive(changed);
        socket.receive(changed);
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Refuse' }),
        );
        await expect(readCall).toHaveBeenCalledTimes(1);
        await expect(
            canvas.queryByRole('button', { name: 'Minutes' }),
        ).toBeNull();
        await expect(lastRefusal(socket)).toMatchObject({
            answer_number: 0,
            bot: 'b1',
        });
    },
};

/** Withdrawn while the API is down: the media server confirms it. */
export const BotRefusedWithoutAPI: Story = {
    args: { bots: [MINUTES] },
    play: async ({ canvas }) => {
        readCall.mockResolvedValue(withBots(MINUTES));
        readConsents.mockResolvedValue([minutesAsks('accepted', 3, 'me')]);
        answerBot.mockRejectedValue(new Error('down'));
        await userEvent.click(canvas.getByRole('button', { name: 'Enter' }));
        const socket = await letIn(1);
        await userEvent.click(
            await canvas.findByRole('button', {
                name: 'Stop sharing my audio',
            }),
        );
        await expect(canvas.getByText('Stopping…')).toBeVisible();
        const refusal = lastRefusal(socket);
        await expect(refusal).toMatchObject({ answer_number: 3, bot: 'b1' });
        socket.receive({
            answer_number: 3,
            bot: 'b1',
            re: refusal?.id,
            type: 'audio_refused',
        });
        await expect(
            await canvas.findByText(
                'Confirmed: Minutes does not get your audio.',
            ),
        ).toBeVisible();
        // The API is still asked, until it records it.
        await waitFor(() => expect(answerBot).toHaveBeenCalledTimes(2), {
            timeout: 3_000,
        });
    },
};

/** Answered on another device: the request goes here. */
export const BotAnsweredElsewhere: Story = {
    args: { bots: [MINUTES] },
    play: async ({ canvas }) => {
        readCall.mockResolvedValue(withBots(MINUTES));
        readConsents.mockResolvedValue([minutesAsks(null, 0)]);
        await userEvent.click(canvas.getByRole('button', { name: 'Enter' }));
        const socket = await letIn(1);
        await canvas.findByRole('button', { name: 'Accept' });
        readConsents.mockResolvedValue([minutesAsks('refused', 1)]);
        socket.receive({ bot: 'b1', call: 'call-1', type: 'bots_changed' });
        await waitFor(() =>
            expect(canvas.queryByRole('button', { name: 'Accept' })).toBeNull(),
        );
        await expect(
            canvas.getByText('Minutes does not get your audio.'),
        ).toBeVisible();
    },
};

/** Removed, then another invitation: said, then asked again. */
export const BotRemovedThenBack: Story = {
    args: { bots: [MINUTES] },
    play: async ({ canvas }) => {
        readCall.mockResolvedValue(withBots(MINUTES));
        readConsents.mockResolvedValue([minutesAsks('accepted', 1, 'me')]);
        await userEvent.click(canvas.getByRole('button', { name: 'Enter' }));
        const socket = await letIn(1);
        await canvas.findByRole('button', { name: 'Stop sharing my audio' });
        readCall.mockResolvedValue(withBots());
        socket.receive({
            bot: 'b1',
            call: 'call-1',
            reason: 'removed',
            type: 'bots_changed',
        });
        await expect(
            (
                await canvas.findAllByText('Minutes was removed from the call.')
            )[0],
        ).toBeInTheDocument();
        await expect(
            canvas.queryByRole('region', { name: 'Minutes' }),
        ).toBeNull();
        readCall.mockResolvedValue(withBots({ ...MINUTES, id: 'b2' }));
        readConsents.mockResolvedValue([
            { ...minutesAsks(null, 0), bot: 'b2' },
        ]);
        socket.receive({ bot: 'b2', call: 'call-1', type: 'bots_changed' });
        await expect(
            await canvas.findByRole('button', { name: 'Accept' }),
        ).toBeVisible();
        await expect(
            canvas.queryByText('Minutes was removed from the call.'),
        ).toBeNull();
    },
};

/** An older server names no bots: nothing is asked of it, nothing shows. */
export const BotsUnknown: Story = {
    play: async ({ canvas }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'Enter' }));
        await letIn(1);
        await new Promise((resolve) => setTimeout(resolve, 600));
        await expect(readCall).not.toHaveBeenCalled();
        await expect(readConsents).not.toHaveBeenCalled();
    },
};
