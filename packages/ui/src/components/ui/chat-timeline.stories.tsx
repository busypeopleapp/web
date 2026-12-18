import * as React from 'react';

import type { ITimeline } from '@busypeople/lib/chats/timeline';
import type { ChatsMessageOutput as Message } from '@busypeople/server/client/api';
import { ChatTimeline } from '@busypeople/ui/components/chat-timeline';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

const message = (seq: number, m: Partial<Message> = {}): Message => ({
    author: seq % 2 ? 'ann' : 'bob',
    body: `Message ${seq}`,
    chat: 'c',
    // Two a day, from June 1st.
    created_at: new Date(
        Date.UTC(2026, 5, 1 + Math.floor((seq - 1) / 2), 12, seq),
    ).toISOString(),
    id: `m${seq}`,
    kind: 'text',
    seq,
    via_app: null,
    ...m,
});

const timeline = (count: number, t: Partial<ITimeline> = {}): ITimeline => ({
    messages: Array.from({ length: count }, (_, i) => message(i + 1)),
    newerDone: true,
    olderDone: true,
    pending: [],
    ...t,
});

const meta: Meta<typeof ChatTimeline> = {
    args: {
        lastReadOnOpen: 4,
        loadingOlder: false,
        me: 'me',
        onLoadOlder: fn(),
        onRead: fn(),
        renderMessage: (m, header) => <p data-header={header}>{m.body}</p>,
        renderPending: (p) => <p>{`Sending ${p.body}`}</p>,
        timeline: timeline(4),
    },
    component: ChatTimeline,
    decorators: [
        (Story) => (
            <div
                style={{
                    display: 'flex',
                    flexDirection: 'column',
                    height: 480,
                }}
            >
                <Story />
            </div>
        ),
    ],
    title: 'UI/ChatTimeline',
};

export default meta;
type Story = StoryObj<typeof ChatTimeline>;

/** Messages split by day, from the start of the chat. */
export const Days: Story = {
    play: async ({ canvas }) => {
        // Queried again on each try: the list may render its rows anew
        // once measured, leaving a row found earlier out of the page.
        await waitFor(() =>
            expect(
                canvas.getByText('This is the start of the chat.'),
            ).toBeVisible(),
        );
        // Shown once measured and scrolled to the bottom.
        await waitFor(() =>
            expect(canvas.getByText('Message 1')).toBeVisible(),
        );
        await waitFor(() =>
            expect(canvas.getByText('Message 4')).toBeVisible(),
        );
        // June 1st and 2nd.
        await expect(canvas.getAllByRole('separator')).toHaveLength(2);
        await expect(canvas.queryByText('New messages')).toBeNull();
    },
};

/** A line above the first message unread when the chat was opened. */
export const NewMessages: Story = {
    args: { lastReadOnOpen: 2 },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const line = await canvas.findByText('New messages');
        const rows = [
            ...canvasElement.querySelectorAll(
                '[data-header], [data-slot="chat-new-messages"]',
            ),
        ];
        const index = rows.findIndex((r) => r.contains(line));
        await expect(rows[index + 1]).toHaveTextContent('Message 3');
        // The first unread message starts a group.
        await expect(rows[index + 1]).toHaveAttribute('data-header', 'true');
    },
};

/** Messages being sent come last. */
export const Sending: Story = {
    args: {
        timeline: timeline(2, {
            pending: [
                {
                    body: 'hi',
                    created_at: '2026-06-02T12:00:00Z',
                    id: 'p',
                    status: 'sending',
                },
            ],
        }),
    },
    play: async ({ canvas }) => {
        await waitFor(() =>
            expect(canvas.getByText('Sending hi')).toBeVisible(),
        );
    },
};

/** Switching chats replaces the list (a loading state in between). */
export const SwitchesChats: Story = {
    play: async ({ canvas, canvasElement }) => {
        await waitFor(() =>
            expect(canvas.getByText('Message 4')).toBeVisible(),
        );
        await userEvent.click(canvas.getByRole('button', { name: 'load' }));
        await userEvent.click(canvas.getByRole('button', { name: 'b' }));
        await waitFor(() =>
            expect(canvas.getByText('Message 2')).toBeVisible(),
        );
        await expect(
            canvasElement.querySelectorAll('[data-slot="chat-timeline"]'),
        ).toHaveLength(1);
    },
    render: (args) => {
        const [chat, setChat] = React.useState<'a' | 'b' | null>('a');
        return (
            <>
                <button type="button" onClick={() => setChat(null)}>
                    load
                </button>
                <button type="button" onClick={() => setChat('b')}>
                    b
                </button>
                {chat ? (
                    <ChatTimeline
                        {...args}
                        key={chat}
                        timeline={timeline(chat === 'a' ? 4 : 2)}
                    />
                ) : (
                    <p>loading</p>
                )}
            </>
        );
    },
};
