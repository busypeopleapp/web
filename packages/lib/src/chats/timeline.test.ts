import {
    applyTimelineEvent,
    emptyTimeline,
    eraseTimelineMember,
    type IPendingMessage,
    latestSeq,
    retryId,
    sendFailure,
    threadTimeline,
    withFailure,
    withMessage,
    withoutPending,
    withoutUnreadReplies,
    withPage,
    withSending,
} from '@busypeople/lib/chats/timeline';
import type { ChatsMessageOutput as Message } from '@busypeople/server/client/api';

import { describe, it } from 'vitest';

const message = (
    id: string,
    seq: number,
    m: Partial<Message> = {},
): Message => ({
    author: 'ann',
    body: id,
    chat: 'c',
    created_at: '2026-06-01T12:00:00Z',
    id,
    kind: 'text',
    seq,
    via_app: null,
    ...m,
});

// Loaded up to the latest message: new ones go at the end.
const latest = withPage(emptyTimeline, [], { direction: 'latest', limit: 50 });

describe('timeline', () => {
    it.concurrent('merges pages by seq, once each', ({ expect }) => {
        let t = withPage(emptyTimeline, [message('b', 2), message('c', 3)], {
            direction: 'latest',
            limit: 2,
        });
        t = withPage(t, [message('a', 1), message('b', 2)], {
            direction: 'older',
            limit: 2,
        });
        expect(t.messages.map((m) => m.id)).toEqual(['a', 'b', 'c']);
        expect(t.olderDone).toBe(false);
        expect(latestSeq(t)).toBe(3);
        t = withPage(t, [], { direction: 'older', limit: 2 });
        expect(t.olderDone).toBe(true);
    });

    it.concurrent('leaves thread replies out of pages', ({ expect }) => {
        const t = withPage(
            emptyTimeline,
            [message('a', 1), message('r', 2, { thread_root: 'a' })],
            { direction: 'latest', limit: 50 },
        );
        expect(t.messages.map((m) => m.id)).toEqual(['a']);
    });

    it.concurrent(
        'applies created, edited and deleted messages',
        ({ expect }) => {
            let t = applyTimelineEvent(latest, {
                data: message('a', 1),
                seq: 1,
                type: 'message.created',
            });
            t = applyTimelineEvent(t, {
                data: message('a', 1, { body: 'edited', edited_at: 'x' }),
                seq: 2,
                type: 'message.updated',
            });
            expect(t.messages[0].body).toBe('edited');
            t = applyTimelineEvent(t, {
                data: message('a', 1, { body: '', deleted_at: 'y' }),
                seq: 3,
                type: 'message.deleted',
            });
            expect(t.messages).toHaveLength(1);
            expect(t.messages[0].deleted_at).toBe('y');
        },
    );

    it.concurrent('counts thread replies on their root', ({ expect }) => {
        let t = withPage(emptyTimeline, [message('a', 1)], {
            direction: 'latest',
            limit: 50,
        });
        t = applyTimelineEvent(t, {
            data: message('r', 2, {
                created_at: '2026-06-01T13:00:00Z',
                thread_root: 'a',
            }),
            seq: 2,
            type: 'message.created',
        });
        expect(t.messages).toHaveLength(1);
        expect(t.messages[0].thread_replies_count).toBe(1);
        expect(t.messages[0].thread_last_reply_at).toBe('2026-06-01T13:00:00Z');
    });

    it.concurrent(
        'never counts a reply twice: replayed, or counted by the server',
        ({ expect }) => {
            // The root as the server sends it: 4 replies, the last at 13:04.
            let t = withPage(
                emptyTimeline,
                [
                    message('a', 1, {
                        thread_last_reply_at: '2026-06-01T13:04:00Z',
                        thread_replies_count: 4,
                    }),
                ],
                { direction: 'latest', limit: 50 },
            );
            const reply = (seq: number, minute: number) =>
                (t = applyTimelineEvent(t, {
                    data: message(`r${seq}`, seq, {
                        created_at: `2026-06-01T13:0${minute}:00Z`,
                        thread_root: 'a',
                    }),
                    seq,
                    type: 'message.created',
                }));
            // A catch-up replays the 4, already counted.
            for (const n of [1, 2, 3, 4]) reply(n + 1, n);
            expect(t.messages[0].thread_replies_count).toBe(4);
            // A new one counts, once even if applied twice.
            reply(6, 5);
            reply(6, 5);
            expect(t.messages[0].thread_replies_count).toBe(5);
            expect(t.messages[0].thread_last_reply_at).toBe(
                '2026-06-01T13:05:00Z',
            );
        },
    );

    it.concurrent(
        'counts unread replies in threads the user follows',
        ({ expect }) => {
            let t = withPage(
                emptyTimeline,
                [
                    message('mine', 1, { author: 'me' }),
                    message('other', 2),
                    message('read', 3, { unread_replies: 2 }),
                ],
                { direction: 'latest', limit: 50 },
            );
            let seq = 10;
            const reply = (root: string, m: Partial<Message> = {}) =>
                (t = applyTimelineEvent(
                    t,
                    {
                        data: message(`r${++seq}`, seq, {
                            author: 'bob',
                            // One a minute, after the roots.
                            created_at: new Date(
                                Date.UTC(2026, 5, 1, 13, seq),
                            ).toISOString(),
                            thread_root: root,
                            ...m,
                        }),
                        type: 'message.created',
                    },
                    'me',
                ));
            const unread = (id: string) =>
                t.messages.find((m) => m.id === id)?.unread_replies ?? 0;

            // Its first message is the user's; unread replies already.
            reply('mine');
            reply('read');
            expect(unread('mine')).toBe(1);
            expect(unread('read')).toBe(3);
            // Not followed, until mentioned or replied to.
            reply('other');
            expect(unread('other')).toBe(0);
            reply('other', { mentions: ['me'] });
            expect(unread('other')).toBe(1);
            // Their own reply reads it, and follows it from then on.
            reply('other', { author: 'me' });
            expect(unread('other')).toBe(0);
            reply('other');
            expect(unread('other')).toBe(1);
            // Read here or elsewhere.
            t = applyTimelineEvent(t, {
                data: { root: 'read', seq: 20 },
                type: 'thread.read',
            });
            expect(unread('read')).toBe(0);
            expect(
                t.messages.find((m) => m.id === 'other')?.thread_replies_count,
            ).toBe(4);
        },
    );

    it.concurrent(
        'clears unread replies once every thread is read',
        ({ expect }) => {
            const t = withPage(
                emptyTimeline,
                [
                    message('a', 1, { unread_replies: 2 }),
                    message('b', 2),
                    message('c', 3, { unread_replies: 1 }),
                ],
                { direction: 'latest', limit: 50 },
            );
            const cleared = withoutUnreadReplies(t);
            expect(cleared.messages.map((m) => m.unread_replies ?? 0)).toEqual([
                0, 0, 0,
            ]);
            // Nothing to clear: the same timeline.
            expect(withoutUnreadReplies(cleared)).toBe(cleared);
        },
    );

    it.concurrent('follows reactions and pins', ({ expect }) => {
        let t = withPage(emptyTimeline, [message('a', 1)], {
            direction: 'latest',
            limit: 50,
        });
        const react = (type: string, user: string) =>
            (t = applyTimelineEvent(t, {
                data: { emoji: '👍', message: 'a', user },
                type,
            }));
        react('reaction.added', 'ann');
        react('reaction.added', 'bob');
        react('reaction.added', 'bob');
        expect(t.messages[0].reactions).toEqual([
            { emoji: '👍', users: ['ann', 'bob'] },
        ]);
        react('reaction.removed', 'ann');
        react('reaction.removed', 'bob');
        expect(t.messages[0].reactions).toEqual([]);
        t = applyTimelineEvent(t, {
            data: { message: 'a' },
            type: 'message.pinned',
        });
        expect(t.messages[0].pinned).toBe(true);
    });

    it.concurrent('replaces a sent message by the stored one', ({ expect }) => {
        let t = withSending(latest, {
            body: 'hi',
            created_at: '2026-06-01T12:00:00Z',
            id: 'p',
        });
        expect(t.pending[0].status).toBe('sending');
        t = withFailure(t, 'p', 'network');
        expect(t.pending[0]).toMatchObject({
            failure: 'network',
            status: 'failed',
        });
        t = applyTimelineEvent(t, {
            data: message('p', 4),
            seq: 4,
            type: 'message.created',
        });
        expect(t.pending).toEqual([]);
        expect(t.messages.map((m) => m.id)).toEqual(['p']);
        expect(
            withoutPending(
                withSending(t, { body: '', created_at: '', id: 'q' }),
                'q',
            ).pending,
        ).toEqual([]);
    });

    it.concurrent('tells why sending failed', ({ expect }) => {
        const http = (status: number, type?: string) => ({
            response: {
                data: type ? { message: 'm', type } : undefined,
                status,
            },
        });
        expect(sendFailure(new Error('offline'))).toBe('network');
        expect(sendFailure(http(503))).toBe('network');
        expect(sendFailure(http(403, 'PlanQuota'))).toBe('quota');
        expect(sendFailure(http(403, 'Forbidden'))).toBe('read-only');
        expect(sendFailure(http(409, 'Conflict'))).toBe('read-only');
        expect(sendFailure(http(422, 'InvalidRequest'))).toBe('refused');
    });

    it.concurrent(
        'keeps the id only for a recent network failure',
        ({ expect }) => {
            const failed = (
                failure: IPendingMessage['failure'],
            ): IPendingMessage => ({
                body: 'hi',
                created_at: '2026-06-01T12:00:00Z',
                failure,
                id: '0190a0e0-0000-7000-8000-000000000001',
                status: 'failed',
            });
            const soon = new Date('2026-06-01T12:01:00Z');
            const late = new Date('2026-06-01T12:10:00Z');
            expect(retryId(failed('network'), soon)).toBe(failed('network').id);
            expect(retryId(failed('network'), late)).not.toBe(
                failed('network').id,
            );
            expect(retryId(failed('refused'), soon)).not.toBe(
                failed('refused').id,
            );
        },
    );

    it.concurrent(
        'waits for the latest before adding new messages',
        ({ expect }) => {
            // Opened around an old message: newer ones aren't loaded yet.
            let t = withPage(
                emptyTimeline,
                [message('a', 1), message('b', 2)],
                {
                    direction: 'around',
                    limit: 50,
                },
            );
            t = applyTimelineEvent(t, {
                data: message('z', 99),
                seq: 99,
                type: 'message.created',
            });
            expect(t.messages.map((m) => m.id)).toEqual(['a', 'b']);
            t = withPage(t, [message('c', 3)], {
                direction: 'newer',
                limit: 50,
            });
            expect(t.newerDone).toBe(true);
            expect(t.olderDone).toBe(false);
            t = applyTimelineEvent(t, {
                data: message('d', 4),
                seq: 4,
                type: 'message.created',
            });
            expect(t.messages.map((m) => m.id)).toEqual(['a', 'b', 'c', 'd']);
        },
    );

    it.concurrent("keeps a thread's replies only", ({ expect }) => {
        let t = withPage(
            threadTimeline('root'),
            [message('r1', 2, { thread_root: 'root' }), message('x', 3)],
            { direction: 'latest', limit: 50 },
        );
        t = applyTimelineEvent(t, {
            data: message('r2', 4, { thread_root: 'root' }),
            seq: 4,
            type: 'message.created',
        });
        t = applyTimelineEvent(t, {
            data: message('y', 5),
            seq: 5,
            type: 'message.created',
        });
        expect(t.messages.map((m) => m.id)).toEqual(['r1', 'r2']);
    });

    it.concurrent('follows poll counts', ({ expect }) => {
        const poll = message('p', 1, {
            kind: 'poll',
            poll: {
                anonymous: false,
                closed: false,
                multiple: false,
                open_options: true,
                options: [
                    { text: 'A', votes: 0 },
                    { text: 'B', votes: 1 },
                ],
            },
        });
        let t = withPage(emptyTimeline, [poll], {
            direction: 'latest',
            limit: 50,
        });
        t = applyTimelineEvent(t, {
            data: { counts: [2, 1], message: 'p', user: 'bob' },
            seq: 2,
            type: 'poll.voted',
        });
        expect(t.messages[0].poll?.options.map((o) => o.votes)).toEqual([2, 1]);
        t = applyTimelineEvent(t, {
            data: {
                counts: [2, 1, 0],
                message: 'p',
                option: { index: 2, text: 'C' },
            },
            seq: 3,
            type: 'poll.option_added',
        });
        // Once, even when the event comes again.
        t = applyTimelineEvent(t, {
            data: {
                counts: [2, 1, 0],
                message: 'p',
                option: { index: 2, text: 'C' },
            },
            type: 'poll.option_added',
        });
        expect(t.messages[0].poll?.options.map((o) => o.text)).toEqual([
            'A',
            'B',
            'C',
        ]);
        t = applyTimelineEvent(t, {
            data: { counts: [2, 2], message: 'p' },
            seq: 3,
            type: 'poll.closed',
        });
        expect(t.messages[0].poll?.closed).toBe(true);
        expect(t.messages[0].poll?.closed_at).toBeTruthy();
        t = withMessage(t, { ...poll, body: 'read again' });
        expect(t.messages[0].body).toBe('read again');
    });

    it.concurrent(
        'shows an erased member’s messages as a former member’s',
        ({ expect }) => {
            const t = withPage(
                emptyTimeline,
                [
                    message('a', 1, {
                        author: 'bob',
                        files: [{ id: 'f' } as never],
                        mentions: ['ann'],
                        thread_replies_count: 2,
                    }),
                    message('b', 2, { mentions: ['bob', 'cid'] }),
                    message('c', 3),
                ],
                { direction: 'latest', limit: 50 },
            );
            const erased = eraseTimelineMember(
                t,
                'bob',
                '2026-06-02T00:00:00Z',
            );
            const [a, b, c] = erased.messages;
            expect(a.author).toBeNull();
            expect(a.body).toBe('');
            expect(a.deleted_at).toBe('2026-06-02T00:00:00Z');
            expect(a.files).toEqual([]);
            expect(a.mentions).toEqual([]);
            // The thread under it stays.
            expect(a.thread_replies_count).toBe(2);
            expect(b.mentions).toEqual(['cid']);
            expect(c).toBe(t.messages[2]);
            // Nothing of theirs: the same timeline.
            expect(eraseTimelineMember(t, 'dan', '2026-06-02T00:00:00Z')).toBe(
                t,
            );
        },
    );
});
