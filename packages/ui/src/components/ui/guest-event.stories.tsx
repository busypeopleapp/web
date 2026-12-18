import { useState } from 'react';

import type { GuestFailure } from '@busypeople/lib/guests/client';
import type { GuestEventOutput } from '@busypeople/server/client/api';
import { GuestEvent } from '@busypeople/ui/components/guest-event';
import { cn } from '@busypeople/ui/lib/utils';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent } from 'storybook/test';

const EVENT: GuestEventOutput = {
    all_day: false,
    answer: 'needs_action',
    answered_at: null,
    email: 'joe@client.example',
    end: '2026-12-21T15:00:00Z',
    location: '12 rue de la Paix, Paris',
    organizer: 'Ada Martin',
    revision: 1,
    start: '2026-12-21T14:00:00Z',
    state: 'active',
    time_zone: 'Europe/Paris',
    title: 'Contract review',
    workspace: 'Acme',
};

const meta: Meta<typeof GuestEvent> = {
    args: {
        event: EVENT,
        linkAnswer: null,
        onAnswer: fn(() => Promise.resolve(null)),
        zone: 'America/New_York',
    },
    component: GuestEvent,
    decorators: [
        (Story) => (
            <div className={cn('max-w-xl')}>
                <Story />
            </div>
        ),
    ],
    // As the page: the event with its answer once sent, or as it is now.
    render: function Render(args) {
        const [event, setEvent] = useState(args.event);
        return (
            <GuestEvent
                {...args}
                event={event}
                onAnswer={async (values) => {
                    const failure = await args.onAnswer(values);
                    if (failure === null) {
                        setEvent({ ...event, ...values, state: 'active' });
                    } else if (failure === 'changed') {
                        setEvent({
                            ...event,
                            location: 'Room 4',
                            revision: event.revision + 1,
                        });
                    } else if (failure === 'closed') {
                        setEvent({ ...event, state: 'cancelled' });
                    }
                    return failure;
                }}
            />
        );
    },
    title: 'UI/GuestEvent',
};

export default meta;
type Story = StoryObj<typeof GuestEvent>;

const ANSWERED: GuestEventOutput = {
    ...EVENT,
    answer: 'accepted',
    answered_at: '2026-12-16T09:00:00Z',
    comment: 'See you there!',
};

/**
 * From the mail's "Maybe": chosen but not sent until confirmed, with a
 * comment; then said, and changed.
 */
export const Answers: Story = {
    args: { linkAnswer: 'tentative' },
    play: async ({ args, canvas }) => {
        // In the visitor's zone.
        await expect(
            canvas.getByText(/December 21, 2026, 9:00\sAM – 10:00\sAM/),
        ).toBeVisible();
        await expect(
            canvas.getByText('In your time zone: America/New_York'),
        ).toBeVisible();
        await expect(canvas.getByText('Organized by Ada Martin')).toBeVisible();
        await expect(
            canvas.getByRole('radio', { name: 'Maybe' }),
        ).toBeChecked();
        await expect(args.onAnswer).not.toHaveBeenCalled();

        await userEvent.type(canvas.getByLabelText('Comment'), 'If I can');
        await userEvent.click(
            canvas.getByRole('button', { name: 'Confirm my answer' }),
        );
        await expect(args.onAnswer).toHaveBeenCalledWith({
            answer: 'tentative',
            comment: 'If I can',
        });
        await expect(
            await canvas.findByText('Your answer: Maybe'),
        ).toBeVisible();

        await userEvent.click(
            canvas.getByRole('button', { name: 'Change my answer' }),
        );
        await expect(canvas.getByLabelText('Comment')).toHaveValue('If I can');
        await userEvent.click(canvas.getByRole('radio', { name: 'No' }));
        await userEvent.click(
            canvas.getByRole('button', { name: 'Confirm my answer' }),
        );
        await expect(await canvas.findByText('Your answer: No')).toBeVisible();
    },
};

/** Opened without an answer: one must be picked. */
export const NeedsAnAnswer: Story = {
    play: async ({ args, canvas }) => {
        await userEvent.click(
            canvas.getByRole('button', { name: 'Confirm my answer' }),
        );
        await expect(await canvas.findByRole('alert')).toBeVisible();
        await expect(args.onAnswer).not.toHaveBeenCalled();
    },
};

/** Already answered: said, not asked again. */
export const Answered: Story = {
    args: { event: ANSWERED, linkAnswer: 'accepted' },
    play: async ({ canvas }) => {
        await expect(canvas.getByText('Your answer: Yes')).toBeVisible();
        await expect(canvas.getByText('See you there!')).toBeVisible();
        await expect(canvas.queryByRole('radiogroup')).toBeNull();
    },
};

/** Another answer picked in the mail: asked, the one given still said. */
export const AnotherAnswerFromTheMail: Story = {
    args: { event: ANSWERED, linkAnswer: 'declined' },
    play: async ({ canvas }) => {
        await expect(canvas.getByRole('radio', { name: 'No' })).toBeChecked();
        await expect(canvas.getByText('Your answer so far: Yes')).toBeVisible();
    },
};

/** Its time changed since the answer, cleared then: to give again. */
export const ChangedSince: Story = {
    args: {
        event: { ...EVENT, comment: 'See you there!', state: 'changed' },
        linkAnswer: 'accepted',
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByText(/changed since your answer/),
        ).toBeVisible();
        await expect(canvas.getByRole('radio', { name: 'Yes' })).toBeChecked();
        await expect(canvas.queryByText(/Your answer/)).toBeNull();
    },
};

/** The event changed while answering: shown again, the comment kept. */
export const ChangesWhileAnswering: Story = {
    args: {
        linkAnswer: 'accepted',
        onAnswer: fn<() => Promise<GuestFailure | null>>(),
    },
    beforeEach: ({ args }) => {
        (args.onAnswer as ReturnType<typeof fn>)
            .mockReset()
            .mockResolvedValueOnce('changed')
            .mockResolvedValue(null);
    },
    play: async ({ canvas }) => {
        await userEvent.type(canvas.getByLabelText('Comment'), 'On my way');
        const confirm = canvas.getByRole('button', {
            name: 'Confirm my answer',
        });
        await userEvent.click(confirm);
        await expect(
            await canvas.findByText(/changed while you were answering/),
        ).toBeVisible();
        await expect(canvas.getByText('Room 4')).toBeVisible();
        await expect(canvas.getByLabelText('Comment')).toHaveValue('On my way');
        await userEvent.click(confirm);
        await expect(await canvas.findByText('Your answer: Yes')).toBeVisible();
        await expect(canvas.queryByText(/while you were answering/)).toBeNull();
    },
};

/** Not sent: said, with everything kept to try again. */
export const NotSent: Story = {
    args: {
        linkAnswer: 'declined',
        onAnswer: fn(() => Promise.resolve('failed' as const)),
    },
    play: async ({ canvas }) => {
        await userEvent.click(
            canvas.getByRole('button', { name: 'Confirm my answer' }),
        );
        await expect(
            await canvas.findByText(/could not be sent/),
        ).toBeVisible();
        await expect(canvas.getByRole('radio', { name: 'No' })).toBeChecked();
    },
};

const closed = (state: GuestEventOutput['state'], text: string): Story => ({
    args: { event: { ...ANSWERED, state }, linkAnswer: 'declined' },
    play: async ({ canvas }) => {
        await expect(canvas.getByText(text)).toBeVisible();
        await expect(canvas.getByText('Your answer: Yes')).toBeVisible();
        await expect(canvas.queryByRole('radiogroup')).toBeNull();
        await expect(canvas.queryByRole('button')).toBeNull();
    },
});

/** Cancelled: no answer to give, whatever the link asks. */
export const Cancelled: Story = closed(
    'cancelled',
    'This event was cancelled.',
);

/** Deleted: its times and place are unknown. */
export const Deleted: Story = {
    args: {
        event: {
            all_day: false,
            answer: 'needs_action',
            answered_at: null,
            email: EVENT.email,
            end: null,
            revision: 0,
            start: null,
            state: 'cancelled',
            title: EVENT.title,
            workspace: EVENT.workspace,
        },
        linkAnswer: 'accepted',
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByText('This event was cancelled.'),
        ).toBeVisible();
        await expect(canvas.queryByText(/time zone/)).toBeNull();
        await expect(canvas.queryByRole('radiogroup')).toBeNull();
    },
};

/** Cancelled while answering: shown as it is now, without the form. */
export const ClosesWhileAnswering: Story = {
    args: {
        linkAnswer: 'accepted',
        onAnswer: fn(() => Promise.resolve('closed' as const)),
    },
    play: async ({ canvas }) => {
        await userEvent.click(
            canvas.getByRole('button', { name: 'Confirm my answer' }),
        );
        await expect(
            await canvas.findByText('This event was cancelled.'),
        ).toBeVisible();
        await expect(canvas.queryByRole('radiogroup')).toBeNull();
    },
};

/** Over. */
export const Passed: Story = closed('passed', 'This event is over.');

/** In a read-only workspace. */
export const ReadOnly: Story = closed(
    'read_only',
    'Answers can’t be sent for now.',
);

/** Two whole days, repeating, at a web address. */
export const AllDay: Story = {
    args: {
        event: {
            ...EVENT,
            all_day: true,
            end: '2026-12-23T00:00:00Z',
            location: 'https://example.com/venue',
            start: '2026-12-21T00:00:00Z',
        },
        repeats: 'Weekly on Monday',
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByText(
                'Monday, December 21, 2026 – Tuesday, December 22, 2026',
            ),
        ).toBeVisible();
        await expect(canvas.queryByText(/time zone/)).toBeNull();
        await expect(canvas.getByText('Weekly on Monday')).toBeVisible();
        await expect(canvas.getByRole('link')).toHaveAttribute(
            'rel',
            'noopener noreferrer',
        );
    },
};
