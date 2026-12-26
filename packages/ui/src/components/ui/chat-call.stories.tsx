import { ChatCallMessage } from '@busypeople/ui/components/chat-call';
import WorkspaceContext from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent } from 'storybook/test';

const meta: Meta<typeof ChatCallMessage> = {
    component: ChatCallMessage,
    tags: ['autodocs'],
    title: 'UI/ChatCallMessage',
};

export default meta;
type Story = StoryObj<typeof ChatCallMessage>;

/** A call going on: joined from the message. */
export const Ongoing: Story = {
    args: {
        onJoin: fn(),
        payload: { call: 'c', kind: 'video', state: 'ongoing' },
    },
    play: async ({ args, canvas }) => {
        await expect(
            canvas.getByText('Video call in progress'),
        ).toBeInTheDocument();
        await userEvent.click(canvas.getByRole('button', { name: 'Join' }));
        await expect(args.onJoin).toHaveBeenCalled();
    },
};

/** Outside working hours: Join disabled, saying why. */
export const JoinBlocked: Story = {
    args: {
        joinBlocked: 'Outside working hours: calls are unavailable.',
        onJoin: fn(),
        payload: { call: 'c', kind: 'audio', state: 'ongoing' },
    },
    play: async ({ canvas }) => {
        const join = canvas.getByRole('button', { name: 'Join' });
        await expect(join).toBeDisabled();
        await expect(join.parentElement).toHaveAttribute(
            'title',
            'Outside working hours: calls are unavailable.',
        );
    },
};

/** People from outside the workspace took part: counted, and said so. */
export const WithGuests: Story = {
    args: {
        payload: {
            call: 'c',
            duration_s: 12 * 60,
            guests: 2,
            kind: 'video',
            people: ['a'],
            state: '',
        },
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByText('Video call · 12 min · 3 people · 2 external'),
        ).toBeVisible();
    },
};

/** A call over: its length and how many took part, no Join. */
export const Ended: Story = {
    args: {
        onJoin: fn(),
        payload: {
            call: 'c',
            duration_s: 12 * 60,
            kind: 'audio',
            people: ['a', 'b', 'c'],
            state: '',
        },
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByText('Call · 12 min · 3 people'),
        ).toBeInTheDocument();
        await expect(canvas.queryByRole('button')).toBeNull();
    },
};

/** A call nobody answered. */
export const Missed: Story = {
    args: { payload: { call: 'c', kind: 'audio', state: 'missed' } },
    play: async ({ canvas }) => {
        await expect(canvas.getByText('Missed call')).toBeInTheDocument();
    },
};

/** Ended by an admin: who, under its length. */
export const EndedByAdmin: Story = {
    args: {
        endedBy: 'Alice',
        payload: {
            call: 'c',
            duration_s: 300,
            ended_by: 'a',
            kind: 'video',
            people: ['a', 'b'],
            state: 'admin',
        },
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByText('Ended by Alice (admin)'),
        ).toBeInTheDocument();
    },
};

/** Cut by the workspace's monthly call hours. */
export const QuotaReached: Story = {
    args: {
        payload: {
            call: 'c',
            duration_s: 3600,
            kind: 'audio',
            people: ['a', 'b'],
            state: 'quota',
        },
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByText('Monthly call hours used up'),
        ).toHaveClass('text-destructive');
    },
};

/** A read-only workspace: the call shows, Join disabled, saying why. */
export const ReadOnlyWorkspace: Story = {
    args: {
        onJoin: fn(),
        payload: { call: 'c', kind: 'audio', state: 'ongoing' },
    },
    decorators: [
        (Story) => (
            <WorkspaceContext.Provider
                value={{ ready: true, state: 'read_only' }}
            >
                <Story />
            </WorkspaceContext.Provider>
        ),
    ],
    play: async ({ canvas }) => {
        await expect(canvas.getByText('Call in progress')).toBeVisible();
        const join = canvas.getByRole('button', { name: 'Join' });
        await expect(join).toBeDisabled();
        await expect(join.parentElement).toHaveAttribute(
            'title',
            'This workspace is read-only.',
        );
    },
};

/** A bot took part: named, apart from the people and their number. */
export const WithABot: Story = {
    args: {
        bots: ['Minutes'],
        payload: {
            bots: ['bot1'],
            call: 'c',
            duration_s: 12 * 60,
            kind: 'video',
            people: ['a', 'b'],
            state: '',
        },
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByText('Video call · 12 min · 2 people'),
        ).toBeVisible();
        await expect(canvas.getByText('With the bot Minutes')).toBeVisible();
    },
};
