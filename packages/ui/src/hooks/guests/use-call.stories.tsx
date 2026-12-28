import * as React from 'react';

import type { IGuestCall } from '@busypeople/lib/guests/call';
import type { GuestsClient } from '@busypeople/lib/guests/client';
import { guestFailure } from '@busypeople/lib/guests/client';
import { GuestCall } from '@busypeople/ui/components/guest-call';
import GuestsContext from '@busypeople/ui/hooks/guests/context';
import useGuestCall from '@busypeople/ui/hooks/guests/use-call';
import {
    loadCallSetup,
    saveCallSetup,
} from '@busypeople/ui/lib/call-setup-storage';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor } from 'storybook/test';

const ME = 'guest-1';
const KEY = 'busypeople-guest-call';

const participant = (user: string, name: string, external = false) => ({
    device: `${user}-device`,
    external,
    joined_at: '',
    name,
    user,
});

const call = (...people: ReturnType<typeof participant>[]) =>
    ({
        chat: null,
        id: 'call-1',
        kind: 'audio',
        participants: people,
        started_at: new Date().toISOString(),
    }) as unknown as NonNullable<IGuestCall['call']>;

const ADA = participant('ada', 'Ada Martin');
const open: IGuestCall = { call: call(ADA), opens_at: null, state: 'open' };
const waiting: IGuestCall = { call: null, opens_at: null, state: 'waiting' };

/** A refusal of the API, by its type. */
const refusal = (status: number, type: string) =>
    Object.assign(new Error('refused'), {
        isAxiosError: true,
        response: { data: { message: 'refused', type }, status },
    });

const getCall = fn<GuestsClient['getCall']>();
const joinCall = fn<GuestsClient['joinCall']>();
const leaveCall = fn<GuestsClient['leaveCall']>();
const getBotConsents = fn<GuestsClient['getBotConsents']>();
const answerBot = fn<GuestsClient['answerBot']>();
const client = {
    answerBot,
    getBotConsents,
    getCall,
    joinCall,
    leaveCall,
} as unknown as GuestsClient;

/** The media servers opened, newest last: they answer nothing. */
const sockets: FakeSocket[] = [];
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

const fail = fn((_message: string, err: unknown) => ({
    attemptsLeft: null,
    failure: guestFailure(err),
}));

const Guest = () => {
    const { calls, giveUp, join, status, step } = useGuestCall({
        fail,
        guest: ME,
        session: 's',
        token: 't',
    });
    if (!status) return <p>Loading</p>;
    return (
        <GuestCall
            backgrounds={[]}
            calls={calls}
            me={ME}
            status={status}
            step={step}
            workspace="Acme"
            onGiveUp={giveUp}
            onJoin={() => void join()}
        />
    );
};

const meta: Meta<typeof Guest> = {
    beforeEach: () => {
        const own = window.WebSocket;
        const media = navigator.mediaDevices;
        const getUserMedia = media.getUserMedia.bind(media);
        const setup = loadCallSetup();
        sockets.length = 0;
        fail.mockClear();
        answerBot.mockReset();
        getBotConsents.mockReset();
        getCall.mockReset().mockResolvedValue(open);
        leaveCall.mockReset().mockResolvedValue(undefined);
        joinCall.mockReset().mockResolvedValue({
            call: call(ADA, participant(ME, 'Joe', true)),
            sfu: {
                expires_at: new Date(Date.now() + 600_000).toISOString(),
                token: 't',
                url: 'ws://sfu.invalid',
            },
        } as unknown as Awaited<ReturnType<GuestsClient['joinCall']>>);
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
    component: Guest,
    decorators: [
        (Story) => (
            <GuestsContext.Provider value={client}>
                <Story />
            </GuestsContext.Provider>
        ),
    ],
    title: 'Hooks/Guests/useCall',
};

export default meta;
type Story = StoryObj<typeof Guest>;

/** Before the event: when it opens, and nothing to press. */
export const Early: Story = {
    beforeEach: () => {
        getCall.mockResolvedValue({
            call: null,
            opens_at: new Date(Date.now() + 3_600_000).toISOString(),
            state: 'early',
        });
    },
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByRole('heading', {
                name: 'The call isn’t open yet',
            }),
        ).toBeVisible();
        await expect(canvas.getByText(/^It opens on /)).toBeVisible();
        await expect(canvas.queryByRole('button')).toBeNull();
    },
};

/** Too far to tell when. */
export const EarlyUnknown: Story = {
    beforeEach: () => {
        getCall.mockResolvedValue({
            call: null,
            opens_at: null,
            state: 'early',
        });
    },
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByText(/^It opens when the event starts/),
        ).toBeVisible();
    },
};

/** Ready before anyone: in on their own once a member is there. */
export const WaitsForAMember: Story = {
    beforeEach: () => {
        getCall.mockResolvedValue(waiting);
    },
    play: async ({ canvas }) => {
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Get ready' }),
        );
        await expect(
            await canvas.findByRole('heading', {
                name: 'Waiting for someone from Acme',
            }),
        ).toBeVisible();
        await expect(joinCall).not.toHaveBeenCalled();
        getCall.mockResolvedValue(open);
        await expect(
            await canvas.findByRole(
                'region',
                { name: 'Call' },
                { timeout: 8_000 },
            ),
        ).toBeVisible();
        await expect(joinCall).toHaveBeenCalledTimes(1);
        await userEvent.click(canvas.getByRole('button', { name: 'Leave' }));
    },
};

/** No longer waiting: not let in when a member comes. */
export const GivesUp: Story = {
    beforeEach: () => {
        getCall.mockResolvedValue(waiting);
    },
    play: async ({ canvas }) => {
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Get ready' }),
        );
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Cancel' }),
        );
        await expect(
            await canvas.findByRole('button', { name: 'Get ready' }),
        ).toBeEnabled();
        await expect(joinCall).not.toHaveBeenCalled();
    },
};

/** In the call: everyone named, no chat, then out, and back if they want. */
export const Joins: Story = {
    play: async ({ canvas }) => {
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Join the call' }),
        );
        await expect(
            await canvas.findByRole('button', { name: 'Ada Martin' }),
        ).toBeVisible();
        await expect(canvas.getByText('Call with Acme')).toBeVisible();
        await expect(
            canvas.queryByRole('button', { name: /chat/i }),
        ).toBeNull();
        await expect(
            canvas.queryByRole('button', { name: 'End for everyone' }),
        ).toBeNull();
        await expect(joinCall).toHaveBeenCalledWith(
            't',
            's',
            expect.stringMatching(/^[\w.:-]{1,64}$/),
        );
        // Neither the link nor the session is kept in the tab.
        await expect(JSON.parse(sessionStorage.getItem(KEY)!)).toEqual({
            callId: 'call-1',
            kind: 'audio',
        });
        await userEvent.click(canvas.getByRole('button', { name: 'Leave' }));
        await expect(leaveCall).toHaveBeenCalled();
        await expect(
            await canvas.findByRole('button', { name: 'Join the call' }),
        ).toBeEnabled();
    },
};

/** As many people as it takes: said, to try again later. */
export const Full: Story = {
    play: async ({ canvas }) => {
        joinCall.mockRejectedValue(refusal(409, 'GuestCallFull'));
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Join the call' }),
        );
        await expect(
            await canvas.findByText(
                'The call is full. Try again when someone leaves.',
            ),
        ).toBeVisible();
        await expect(
            canvas.getByRole('button', { name: 'Join the call' }),
        ).toBeEnabled();
    },
};

/** No media server can carry it: said, to try again later. */
export const NoServer: Story = {
    play: async ({ canvas }) => {
        joinCall.mockRejectedValue(refusal(503, 'NoMediaServer'));
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Join the call' }),
        );
        await expect(
            await canvas.findByText(
                'No media server can take the call for now. Try again in a few minutes.',
            ),
        ).toBeVisible();
        await expect(
            canvas.getByRole('button', { name: 'Join the call' }),
        ).toBeEnabled();
    },
};

/** Access withdrawn during the call: out, and the API asked why. */
export const Revoked: Story = {
    play: async ({ canvas }) => {
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Join the call' }),
        );
        await canvas.findByRole('region', { name: 'Call' });
        await waitFor(() => expect(sockets.length).toBeGreaterThan(0));
        getCall.mockRejectedValue(refusal(410, 'GuestInvitationRevoked'));
        sockets.at(-1)?.onclose?.({ code: 4403, reason: '' });
        await waitFor(() =>
            expect(fail).toHaveReturnedWith(
                expect.objectContaining({ failure: 'revoked' }),
            ),
        );
        await expect(canvas.queryByRole('region', { name: 'Call' })).toBeNull();
        await expect(joinCall).toHaveBeenCalledTimes(1);
    },
};

/** Reloaded, but this link opens another call: not joined unasked. */
export const AnotherCall: Story = {
    beforeEach: () => {
        sessionStorage.setItem(
            KEY,
            JSON.stringify({ callId: 'call-0', kind: 'audio' }),
        );
    },
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByRole('button', { name: 'Join the call' }),
        ).toBeEnabled();
        await expect(joinCall).not.toHaveBeenCalled();
    },
};

const withMinutes = {
    ...call(ADA, participant(ME, 'Joe', true)),
    bots: [
        {
            id: 'b1',
            integration: 'i1',
            invited_at: '',
            invited_by: { name: 'Ada Martin', user: 'ada' },
            name: 'Minutes',
            state: 'listening' as const,
            user: 'u1',
        },
    ],
};

/**
 * A bot in the call: a guest is asked as anyone, and sees who it hears by
 * name. It left as they answered: the request goes, the visit goes on.
 */
export const AskedByABot: Story = {
    play: async ({ canvas }) => {
        getCall.mockResolvedValue({ ...open, call: withMinutes });
        joinCall.mockResolvedValue({ call: withMinutes });
        getBotConsents.mockResolvedValue([
            {
                answer: null,
                answer_number: 0,
                bot: 'b1',
                heard: [{ external: false, user: 'ada' }],
                privacy_url: { locale: 'en_US', url: 'https://example.com/' },
                reason: { locale: 'en_US', text: 'I write the minutes.' },
            },
        ]);
        answerBot.mockRejectedValue(refusal(410, 'ConsentBotGone'));
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Join the call' }),
        );
        await expect(
            await canvas.findByText(/It gets the audio of: Ada Martin/),
        ).toBeVisible();
        getBotConsents.mockResolvedValue([]);
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Accept' }),
        );
        await waitFor(() =>
            expect(canvas.queryByRole('button', { name: 'Accept' })).toBeNull(),
        );
        await expect(answerBot).toHaveBeenCalledWith(
            't',
            's',
            'b1',
            'accepted',
        );
        await expect(
            canvas.getByRole('region', { name: 'Call' }),
        ).toBeVisible();
        // Told of it, but it doesn't end the visit.
        await expect(fail).toHaveReturnedWith(
            expect.objectContaining({ failure: 'bot_gone' }),
        );
    },
};

/** An unnamed refusal about a bot isn't taken for a wrong link. */
export const BotsUnreadable: Story = {
    play: async ({ canvas }) => {
        getCall.mockResolvedValue({ ...open, call: withMinutes });
        joinCall.mockResolvedValue({ call: withMinutes });
        getBotConsents.mockRejectedValue(
            Object.assign(new Error('refused'), {
                isAxiosError: true,
                response: { data: null, status: 404 },
            }),
        );
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Join the call' }),
        );
        await waitFor(() => expect(getBotConsents).toHaveBeenCalled());
        await expect(
            canvas.getByRole('region', { name: 'Call' }),
        ).toBeVisible();
        await expect(fail).not.toHaveBeenCalled();
    },
};
