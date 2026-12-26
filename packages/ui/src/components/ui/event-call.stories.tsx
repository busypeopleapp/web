import * as React from 'react';

import type { IRealtimeFrame } from '@busypeople/lib/realtime/client';
import type {
    CalendarsApi,
    CalendarsEventCallOutput as EventCallOutput,
} from '@busypeople/server/client/api';
import { EventCall } from '@busypeople/ui/components/event-call';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import CallsContext, {
    type IActiveCall,
} from '@busypeople/ui/hooks/calls/context';
import callsDefault from '@busypeople/ui/hooks/calls/default';
import RealtimeContext from '@busypeople/ui/hooks/realtime/context';
import realtimeDefault from '@busypeople/ui/hooks/realtime/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { DateTime } from 'luxon';
import { expect, fn, screen, userEvent, waitFor, within } from 'storybook/test';

const target = { event: 'e1', occurrence: '2026-12-17T09:00:00Z' };
const soon = DateTime.now().plus({ hours: 2 });

const status = (
    state: EventCallOutput['state'],
    people: string[] = [],
): EventCallOutput => ({
    call: people.length
        ? ({
              id: 'c1',
              kind: 'audio',
              participants: people.map((user) => ({ user })),
          } as unknown as EventCallOutput['call'])
        : null,
    closes_at: soon.plus({ hours: 13 }).toISO(),
    opens_at: soon.toISO(),
    state,
});

// What the server says of the call now, changed by the stories.
let now: EventCallOutput | null = null;
const listeners = new Set<(frame: IRealtimeFrame) => void>();
const read = fn((_workspace: string, _event: string, _occurrence?: string) =>
    now ? Promise.resolve({ data: now }) : Promise.reject(new Error('no call')),
);
const joinEvent = fn(() => Promise.resolve());
const removeBot = fn(() => Promise.resolve());

const api = { calendarsEventsIdCallGet: read } as unknown as CalendarsApi;

const meta: Meta<typeof EventCall> = {
    args: { onJoin: fn(), organizer: false, target, title: 'Weekly review' },
    beforeEach: () => {
        read.mockClear();
        joinEvent.mockClear();
        removeBot.mockClear();
    },
    component: EventCall,
    decorators: [
        (Story, { parameters }) => (
            <APIContext.Provider
                value={{ ...apiDefault, calendars: api, ready: true }}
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
                            subscribe: (listener) => {
                                listeners.add(listener);
                                return () => listeners.delete(listener);
                            },
                        }}
                    >
                        <CallsContext.Provider
                            value={{
                                ...callsDefault,
                                active: (parameters.active ??
                                    null) as IActiveCall | null,
                                joinEvent,
                                removeBot,
                            }}
                        >
                            <div style={{ width: 300 }}>
                                <Story />
                            </div>
                        </CallsContext.Provider>
                    </RealtimeContext.Provider>
                </WorkspaceContext.Provider>
            </APIContext.Provider>
        ),
    ],
    title: 'Components/EventCall',
};

export default meta;
type Story = StoryObj<typeof EventCall>;

/** Too early: when it opens, and no button. */
export const Early: Story = {
    beforeEach: () => {
        now = status('early');
    },
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByText(/^The call opens on /),
        ).toBeVisible();
        await expect(canvas.queryByRole('button')).toBeNull();
        await expect(read).toHaveBeenCalledWith('w1', 'e1', target.occurrence);
    },
};

/** Open, with nobody in it: anyone invited starts it, with video. */
export const Open: Story = {
    beforeEach: () => {
        now = status('open');
    },
    play: async ({ args, canvas }) => {
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Start the call' }),
        );
        await expect(args.onJoin).toHaveBeenCalled();
        await expect(joinEvent).toHaveBeenCalledWith(
            { ...target, organizer: false, title: 'Weekly review' },
            'video',
        );
    },
};

/** Started by someone else while it's shown: joined as it is. */
export const Started: Story = {
    beforeEach: () => {
        now = status('open');
    },
    play: async ({ canvas }) => {
        await canvas.findByRole('button', { name: 'Start the call' });
        now = status('ongoing', ['u2', 'u3']);
        const tell = (event: string) =>
            listeners.forEach((l) =>
                l({
                    data: {
                        data: {
                            call: 'c1',
                            event,
                            occurrence: '2026-12-17T10:00:00+01:00',
                        },
                        type: 'event.call_started',
                    },
                    type: 'calendar.event',
                    workspace: 'w1',
                } as IRealtimeFrame),
            );
        // Another event's: not read again.
        tell('e2');
        await expect(read).toHaveBeenCalledTimes(1);
        tell('e1');
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Join the call' }),
        );
        await expect(canvas.getByText('2 people in the call')).toBeVisible();
        await expect(joinEvent).toHaveBeenCalledWith(
            expect.objectContaining({ event: 'e1' }),
            'audio',
        );
    },
};

/** This tab is in it: nothing to join. */
export const Inside: Story = {
    beforeEach: () => {
        now = status('ongoing', ['me']);
    },
    parameters: { active: { event: target } },
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByText('You are in this call.'),
        ).toBeVisible();
        await expect(canvas.queryByRole('button')).toBeNull();
    },
};

/** Long after the event: over. */
export const Over: Story = {
    beforeEach: () => {
        now = status('over');
    },
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByText('The call is over.'),
        ).toBeVisible();
        await expect(canvas.queryByRole('button')).toBeNull();
    },
};

/** Without a call (or not for the user): nothing shown. */
export const NoCall: Story = {
    beforeEach: () => {
        now = null;
    },
    play: async ({ canvas }) => {
        await waitFor(() => expect(read).toHaveBeenCalled());
        await expect(canvas.queryByRole('region')).toBeNull();
    },
};

/** A call with a bot, which the event's creator may remove or not. */
const withBot = (can_remove_bot: boolean, state = 'listening') => {
    const read = status('ongoing', ['a', 'b']);
    return {
        ...read,
        call: {
            ...read.call,
            bots: [
                {
                    id: 'b1',
                    integration: 'i1',
                    invited_at: soon.toISO(),
                    name: 'Minutes',
                    state,
                    user: 'bot1',
                },
            ],
            can_remove_bot,
        } as unknown as EventCallOutput['call'],
    };
};

/**
 * A bot in it: apart from the people counted; the event's creator removes
 * it without being in the call.
 */
export const WithABot: Story = {
    beforeEach: () => {
        now = withBot(true);
    },
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByText('2 people in the call'),
        ).toBeVisible();
        await expect(canvas.getByText('It is in the call.')).toBeVisible();
        await userEvent.click(
            canvas.getByRole('button', { name: 'Remove Minutes' }),
        );
        const dialog = within(await screen.findByRole('alertdialog'));
        await expect(removeBot).not.toHaveBeenCalled();
        await userEvent.click(dialog.getByRole('button', { name: 'Confirm' }));
        await waitFor(() =>
            expect(removeBot).toHaveBeenCalledWith(
                { event: target },
                'c1',
                'b1',
            ),
        );
        await waitFor(() => expect(canvas.queryByText('Minutes')).toBeNull());
    },
};

/** Someone else sees the bot, and can't remove it. */
export const WithABotNotTheirs: Story = {
    beforeEach: () => {
        now = withBot(false, 'invited');
    },
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByText('Waiting for it to join…'),
        ).toBeVisible();
        await expect(
            canvas.queryByRole('button', { name: /Minutes/ }),
        ).toBeNull();
    },
};
