import * as React from 'react';

import type { IChatEvent } from '@busypeople/lib/chats/sync';
import type { IRealtimeFrame } from '@busypeople/lib/realtime/client';
import type {
    ChatsApi,
    ChatsMessageOutput as Message,
} from '@busypeople/server/client/api';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import AuthContext, { type User } from '@busypeople/ui/hooks/auth/context';
import authDefault from '@busypeople/ui/hooks/auth/default';
import useChatTimeline from '@busypeople/ui/hooks/chats/use-timeline';
import RealtimeContext from '@busypeople/ui/hooks/realtime/context';
import realtimeDefault from '@busypeople/ui/hooks/realtime/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor } from 'storybook/test';

const message = (seq: number, m: Partial<Message> = {}): Message => ({
    author: 'ann',
    body: `m${seq}`,
    chat: 'c',
    created_at: '2026-06-01T12:00:00Z',
    id: `0190a0e0-0000-7000-8000-${String(seq).padStart(12, '0')}`,
    kind: 'text',
    seq,
    via_app: null,
    ...m,
});

/**
 * A chat of `count` messages behind a fake API, with a socket to push
 * frames through. `post` decides how sending answers.
 */
// Each environment is a workspace of its own: opened chats are kept by
// workspace and chat, and must not carry over from one story to the next.
let environments = 0;

function createEnv(
    count: number,
    post: (input: { body: string; id: string }) => Promise<unknown> = () =>
        Promise.resolve(),
) {
    const workspace = `w${++environments}`;
    const messages = Array.from({ length: count }, (_, i) => message(i + 1));
    const events: IChatEvent[] = [];
    const listeners = new Set<(frame: IRealtimeFrame) => void>();
    const calls = {
        posted: [] as string[],
        reads: [] as number[],
        threadReads: [] as number[],
    };

    const api = {
        chatsIdEventsGet: (_w: string, _c: string, after: number) =>
            Promise.resolve({
                data: {
                    list: events.filter((e) => (e.seq ?? 0) > after),
                    more: false,
                },
            }),
        chatsIdMessagesGet: (
            _w: string,
            chatId: string,
            before: number | undefined,
            after: number | undefined,
            around: null | string | undefined,
            limit: number,
        ) => {
            // Another chat: two messages of its own.
            if (chatId !== 'c') {
                return Promise.resolve({
                    data: {
                        list: [1, 2].map((seq) =>
                            message(seq, {
                                body: `${chatId} ${seq}`,
                                chat: chatId,
                            }),
                        ),
                    },
                });
            }
            if (around) {
                const at = messages.findIndex((m) => m.id === around);
                const from = Math.max(0, at - Math.floor(limit / 2));
                return Promise.resolve({
                    data: { list: messages.slice(from, from + limit) },
                });
            }
            if (after !== undefined) {
                return Promise.resolve({
                    data: {
                        list: messages
                            .filter((m) => m.seq > after)
                            .slice(0, limit),
                    },
                });
            }
            const older = messages.filter(
                (m) => before === undefined || m.seq < before,
            );
            return Promise.resolve({
                data: { list: older.slice(-limit) },
            });
        },
        chatsIdMessagesMessageIdDelete: () => Promise.resolve({}),
        chatsIdMessagesMessageIdPatch: (
            _w: string,
            _c: string,
            id: string,
            input: { body: string },
        ) =>
            Promise.resolve({
                data: {
                    ...messages.find((m) => m.id === id)!,
                    body: input.body,
                    edited_at: '2026-06-01T12:05:00Z',
                },
            }),
        chatsIdMessagesMessageIdPinPut: () => Promise.resolve({}),
        chatsIdMessagesMessageIdReactionsEmojiPut: (
            _w: string,
            _c: string,
            _id: string,
            emoji: string,
        ) =>
            emoji === '🚫'
                ? Promise.reject(new Error('refused'))
                : Promise.resolve({}),
        chatsIdMessagesMessageIdThreadGet: (
            _w: string,
            _c: string,
            root: string,
            after: number | undefined,
            limit: number,
        ) =>
            Promise.resolve({
                data: {
                    replies: messages
                        .filter(
                            (m) =>
                                m.thread_root === root &&
                                (after === undefined || m.seq > after),
                        )
                        .slice(0, limit),
                    root: messages.find((m) => m.id === root),
                },
            }),
        chatsIdMessagesMessageIdVotesPut: (
            _w: string,
            _c: string,
            id: string,
            input: { options: number[] },
        ) => {
            const poll = messages.find((m) => m.id === id)!;
            poll.poll = {
                ...poll.poll!,
                my_votes: input.options,
                options: poll.poll!.options.map((o, i) => ({
                    ...o,
                    votes: o.votes + (input.options.includes(i) ? 1 : 0),
                })),
            };
            return Promise.resolve({});
        },
        chatsIdMessagesPost: (
            _w: string,
            _c: string,
            input: { body: string; id: string; thread_root?: string },
        ) => {
            calls.posted.push(input.id);
            return post(input).then(() => {
                const stored = message(messages.length + 1, {
                    author: 'me',
                    body: input.body,
                    id: input.id,
                    thread_root: input.thread_root,
                });
                messages.push(stored);
                return { data: stored };
            });
        },
        chatsIdReadPost: (_w: string, _c: string, input: { seq: number }) => {
            calls.reads.push(input.seq);
            return Promise.resolve({ data: { last_read_seq: input.seq } });
        },
        chatsIdThreadsMessageIdReadPost: (
            _w: string,
            _c: string,
            _root: string,
            input: { seq: number },
        ) => {
            calls.threadReads.push(input.seq);
            return Promise.resolve({ data: { last_read_seq: input.seq } });
        },
    } as unknown as ChatsApi;

    const decorator = (Story: React.ComponentType) => (
        <APIContext.Provider value={{ ...apiDefault, chats: api, ready: true }}>
            <AuthContext.Provider
                value={{
                    ...authDefault,
                    ready: true,
                    user: { id: 'me' } as User,
                }}
            >
                <WorkspaceContext.Provider
                    value={{
                        ready: true,
                        workspace: { id: workspace } as Workspace,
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
                        <Story />
                    </RealtimeContext.Provider>
                </WorkspaceContext.Provider>
            </AuthContext.Provider>
        </APIContext.Provider>
    );

    // A change on the server: stored for catch-ups, sent unless `missed`.
    const change = (event: IChatEvent, missed = false) => {
        events.push(event);
        if (event.type === 'message.created') {
            messages.push(event.data as Message);
        }
        if (missed) return;
        for (const listener of listeners) {
            listener({
                chat: 'c',
                data: event,
                seq: event.seq,
                type: 'chat.event',
                workspace,
            });
        }
    };

    return { calls, change, decorator, message };
}

const Harness = ({
    lastReadSeq,
    thread,
}: {
    lastReadSeq: number;
    thread?: string;
}) => {
    const [chatId, setChatId] = React.useState('c');
    const t = useChatTimeline({ id: chatId, lastReadSeq, lastSeq: 0 }, true, {
        thread,
    });
    const first = t.timeline.messages[0];
    const last = t.timeline.messages.at(-1);
    return (
        <div>
            <span data-testid="state">
                {t.loading
                    ? 'loading'
                    : `${t.timeline.messages.length} messages, ${first?.seq}-${last?.seq}`}
            </span>
            <ul>
                {t.timeline.messages.slice(-3).map((m) => (
                    <li key={m.id}>{`${m.seq}: ${m.body}`}</li>
                ))}
                {t.timeline.pending.map((p) => (
                    <li key={p.id}>
                        {`pending ${p.body}: ${p.status} ${p.failure ?? ''}`}
                        <button type="button" onClick={() => t.retry(p.id)}>
                            retry {p.body}
                        </button>
                    </li>
                ))}
            </ul>
            <span data-testid="window">
                {`${t.timeline.newerDone ? 'latest' : 'older'} ${t.target ?? 'none'} #${t.generation}`}
            </span>
            <span data-testid="first">
                {`${first?.reactions?.map((r) => `${r.emoji}${r.users.length}`).join(' ') ?? ''} ${first?.pinned ? 'pinned' : ''}`}
            </span>
            <button type="button" onClick={() => t.jumpTo(message(10).id)}>
                jump
            </button>
            <span data-testid="votes">
                {first?.poll
                    ? `${first.poll.options.map((o) => o.votes).join(',')} [${first.poll.my_votes?.join(',')}]`
                    : ''}
            </span>
            <span data-testid="root">
                {t.root
                    ? `${t.root.body} ${t.root.reactions?.length ?? 0}`
                    : 'no root'}
            </span>
            <button type="button" onClick={() => void t.vote(first!.id, [1])}>
                vote
            </button>
            <button type="button" onClick={t.loadNewer}>
                newer
            </button>
            <button
                type="button"
                onClick={() => {
                    void t.react(first!.id, '👍', true);
                    void t.react(first!.id, '🚫', true).catch(() => undefined);
                    void t.pin(first!.id, true);
                }}
            >
                react
            </button>
            <button type="button" onClick={() => setChatId('other')}>
                switch
            </button>
            <button type="button" onClick={() => t.send('hello')}>
                send
            </button>
            <button
                type="button"
                onClick={() => void t.edit(last!.id, 'edited')}
            >
                edit last
            </button>
            <button
                type="button"
                onClick={() => {
                    t.markRead(last!.seq - 1);
                    t.markRead(last!.seq);
                }}
            >
                read
            </button>
        </div>
    );
};

const meta: Meta<typeof Harness> = {
    args: { lastReadSeq: 0 },
    component: Harness,
    title: 'Hooks/useChatTimeline',
};

export default meta;
type Story = StoryObj<typeof Harness>;

const unread = createEnv(120);

/** Opening a chat loads older pages until the first unread message. */
export const LoadsUpToTheFirstUnread: Story = {
    args: { lastReadSeq: 10 },
    decorators: [unread.decorator],
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByText('120 messages, 1-120'),
        ).toBeInTheDocument();
    },
};

const latest = createEnv(120);

/** Everything read: only the latest page. */
export const LoadsTheLatestPage: Story = {
    args: { lastReadSeq: 120 },
    decorators: [latest.decorator],
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByText('50 messages, 71-120'),
        ).toBeInTheDocument();
    },
};

const live = createEnv(3);

/** Live events apply; a gap fetches what was missed first. */
export const FollowsEvents: Story = {
    args: { lastReadSeq: 3 },
    decorators: [live.decorator],
    play: async ({ canvas }) => {
        await canvas.findByText('3 messages, 1-3');
        live.change({
            data: live.message(4, { body: 'live' }),
            seq: 4,
            type: 'message.created',
        });
        await expect(await canvas.findByText('4: live')).toBeInTheDocument();
        live.change(
            {
                data: live.message(5, { body: 'missed' }),
                seq: 5,
                type: 'message.created',
            },
            true,
        );
        live.change({
            data: live.message(4, { body: 'live, edited' }),
            seq: 6,
            type: 'message.updated',
        });
        await expect(await canvas.findByText('5: missed')).toBeInTheDocument();
        await expect(
            await canvas.findByText('4: live, edited'),
        ).toBeInTheDocument();
    },
};

let failures = 1;
const flaky = createEnv(1, () =>
    failures-- > 0 ? Promise.reject(new Error('offline')) : Promise.resolve(),
);

/** A message lost to the network is sent again with the same id. */
export const RetriesWithTheSameId: Story = {
    args: { lastReadSeq: 1 },
    decorators: [flaky.decorator],
    play: async ({ canvas }) => {
        await canvas.findByText('1 messages, 1-1');
        await userEvent.click(canvas.getByRole('button', { name: 'send' }));
        await expect(
            await canvas.findByText(/pending hello: failed network/),
        ).toBeInTheDocument();
        await userEvent.click(
            canvas.getByRole('button', { name: 'retry hello' }),
        );
        await expect(await canvas.findByText('2: hello')).toBeInTheDocument();
        await expect(flaky.calls.posted).toHaveLength(2);
        await expect(flaky.calls.posted[1]).toBe(flaky.calls.posted[0]);
    },
};

const quota = createEnv(1, () =>
    Promise.reject({
        response: {
            data: { message: 'quota', type: 'PlanQuota' },
            status: 403,
        },
    }),
);

/** The workspace's message quota is reached: the message stays, failed. */
export const QuotaReached: Story = {
    args: { lastReadSeq: 1 },
    decorators: [quota.decorator],
    play: async ({ canvas }) => {
        await canvas.findByText('1 messages, 1-1');
        await userEvent.click(canvas.getByRole('button', { name: 'send' }));
        await expect(
            await canvas.findByText(/pending hello: failed quota/),
        ).toBeInTheDocument();
    },
};

const edits = createEnv(2);

/** Editing replaces the message; reading sends the latest seq once. */
export const EditsAndReads: Story = {
    args: { lastReadSeq: 0 },
    decorators: [edits.decorator],
    play: async ({ canvas }) => {
        await canvas.findByText('2 messages, 1-2');
        await userEvent.click(
            canvas.getByRole('button', { name: 'edit last' }),
        );
        await expect(await canvas.findByText('2: edited')).toBeInTheDocument();
        await userEvent.click(canvas.getByRole('button', { name: 'read' }));
        await waitFor(() => expect(edits.calls.reads).toEqual([2]), {
            timeout: 3000,
        });
    },
};

const switching = createEnv(3);

/** Opening another chat shows its messages only. */
export const SwitchesChats: Story = {
    args: { lastReadSeq: 3 },
    decorators: [switching.decorator],
    play: async ({ canvas }) => {
        await canvas.findByText('3 messages, 1-3');
        await userEvent.click(canvas.getByRole('button', { name: 'switch' }));
        await expect(
            await canvas.findByText('2 messages, 1-2'),
        ).toBeInTheDocument();
        await expect(canvas.getByText('2: other 2')).toBeInTheDocument();
        await expect(canvas.queryByText('3: m3')).toBeNull();
    },
};

const jumps = createEnv(120);

/**
 * Opening a message loads around it; newer pages follow until the latest;
 * sending from there goes back to the latest first.
 */
export const JumpsToAMessage: Story = {
    args: { lastReadSeq: 120 },
    decorators: [jumps.decorator],
    play: async ({ canvas }) => {
        await canvas.findByText('50 messages, 71-120');
        await userEvent.click(canvas.getByRole('button', { name: 'jump' }));
        await expect(
            await canvas.findByText('50 messages, 1-50'),
        ).toBeInTheDocument();
        const at = canvas.getByTestId('window');
        await expect(at).toHaveTextContent(`older ${jumps.message(10).id} #1`);
        // Live messages wait for the latest to be loaded.
        jumps.change({
            data: jumps.message(121, { body: 'live' }),
            seq: 121,
            type: 'message.created',
        });
        await userEvent.click(canvas.getByRole('button', { name: 'newer' }));
        await expect(
            await canvas.findByText('100 messages, 1-100'),
        ).toBeInTheDocument();
        await userEvent.click(canvas.getByRole('button', { name: 'send' }));
        await expect(await canvas.findByText(/: hello/)).toBeInTheDocument();
        await expect(at).toHaveTextContent('latest none');
    },
};

const reactions = createEnv(2);

/** A reaction shows at once; a refused one goes away. Pins too. */
export const ReactsAndPins: Story = {
    args: { lastReadSeq: 2 },
    decorators: [reactions.decorator],
    play: async ({ canvas }) => {
        await canvas.findByText('2 messages, 1-2');
        await userEvent.click(canvas.getByRole('button', { name: 'react' }));
        await waitFor(() =>
            expect(canvas.getByTestId('first')).toHaveTextContent(
                /^👍1 pinned$/,
            ),
        );
    },
};

const threads = createEnv(2);
threads.change(
    {
        data: threads.message(3, {
            body: 'first reply',
            thread_root: threads.message(1).id,
        }),
        seq: 3,
        type: 'message.created',
    },
    true,
);

/**
 * A thread: its first message apart, its replies; replies posted live
 * show, reactions to the first message too, and sending replies there.
 */
export const Thread: Story = {
    args: { lastReadSeq: 0, thread: threads.message(1).id },
    decorators: [threads.decorator],
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByText('1 messages, 3-3'),
        ).toBeInTheDocument();
        await expect(canvas.getByTestId('root')).toHaveTextContent('m1 0');
        threads.change({
            data: threads.message(4, {
                body: 'live reply',
                thread_root: threads.message(1).id,
            }),
            seq: 4,
            type: 'message.created',
        });
        threads.change({
            data: { emoji: '👍', message: threads.message(1).id, user: 'ann' },
            seq: 5,
            type: 'reaction.added',
        });
        await expect(
            await canvas.findByText('4: live reply'),
        ).toBeInTheDocument();
        await expect(canvas.getByTestId('root')).toHaveTextContent('m1 1');
        await userEvent.click(canvas.getByRole('button', { name: 'send' }));
        await expect(await canvas.findByText(/: hello/)).toBeInTheDocument();
    },
};

/**
 * A thread whose replies are older than the chat's read position: read,
 * they are marked read in the thread all the same (its own position).
 */
export const ReadsAThreadBehindTheChat: Story = {
    args: { lastReadSeq: 50, thread: threads.message(1).id },
    decorators: [threads.decorator],
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByText(/messages, 3-/),
        ).toBeInTheDocument();
        threads.calls.threadReads.length = 0;
        await userEvent.click(canvas.getByRole('button', { name: 'read' }));
        await waitFor(
            () => expect(threads.calls.threadReads.length).toBeGreaterThan(0),
            { timeout: 3_000 },
        );
    },
};

const polls = createEnv(0);
polls.change(
    {
        data: polls.message(1, {
            kind: 'poll',
            poll: {
                anonymous: false,
                closed: false,
                multiple: false,
                my_votes: [],
                open_options: false,
                options: [
                    { text: 'A', votes: 0 },
                    { text: 'B', votes: 0 },
                ],
            },
        }),
        seq: 1,
        type: 'message.created',
    },
    true,
);

/**
 * A vote is sent, then the poll read again with the user's votes; options
 * added elsewhere show live.
 */
export const Votes: Story = {
    args: { lastReadSeq: 1 },
    decorators: [polls.decorator],
    play: async ({ canvas }) => {
        await canvas.findByText('1 messages, 1-1');
        await userEvent.click(canvas.getByRole('button', { name: 'vote' }));
        await waitFor(() =>
            expect(canvas.getByTestId('votes')).toHaveTextContent('0,1 [1]'),
        );
        // An option added elsewhere shows live.
        polls.change({
            data: {
                counts: [0, 1, 0],
                message: polls.message(1).id,
                option: { index: 2, text: 'C' },
            },
            seq: 2,
            type: 'poll.option_added',
        });
        await waitFor(() =>
            expect(canvas.getByTestId('votes')).toHaveTextContent('0,1,0 [1]'),
        );
    },
};

const reopened = createEnv(3);

/** Reopening a chat shows its messages at once, then what was missed. */
export const ReopensAtOnce: Story = {
    args: { lastReadSeq: 3 },
    decorators: [reopened.decorator],
    play: async ({ canvas }) => {
        await canvas.findByText('3 messages, 1-3');
        await userEvent.click(canvas.getByRole('button', { name: 'close' }));
        // Missed while closed.
        reopened.change(
            {
                data: reopened.message(4, { body: 'while away' }),
                seq: 4,
                type: 'message.created',
            },
            true,
        );
        await userEvent.click(canvas.getByRole('button', { name: 'reopen' }));
        // No loading: the kept messages first.
        await expect(canvas.getByTestId('state')).not.toHaveTextContent(
            'loading',
        );
        await expect(
            await canvas.findByText('4: while away'),
        ).toBeInTheDocument();
    },
    render: (args) => {
        const [open, setOpen] = React.useState(true);
        return (
            <>
                <button type="button" onClick={() => setOpen(false)}>
                    close
                </button>
                <button type="button" onClick={() => setOpen(true)}>
                    reopen
                </button>
                {open && <Harness {...args} />}
            </>
        );
    },
};
