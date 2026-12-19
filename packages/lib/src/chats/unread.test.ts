import {
    applyMessageCreated,
    applyMessageDeleted,
    applyRead,
    chatBadgeCount,
    formatUnread,
    isMuted,
    type IChatUnread,
    type IUnreadMessage,
    messageNotice,
    visibleUnread,
} from '@busypeople/lib/chats/unread';

import { describe, it } from 'vitest';

const ME = 'me';
const state: IChatUnread = {
    chat: 'c',
    last_read_seq: 10,
    last_seq: 12,
    mentions: 0,
    threads: 0,
    unread: 2,
};
const msg = (m: Partial<IUnreadMessage> = {}): IUnreadMessage => ({
    author: 'other',
    kind: 'text',
    seq: 13,
    ...m,
});

describe.concurrent('@busypeople/lib/chats/unread', () => {
    it.concurrent(
        'leaves out the unread messages that only carry a reaction',
        ({ expect }) => {
            expect(visibleUnread(state)).toBe(2);
            // 12 unread and a reaction; 9 was read already.
            expect(visibleUnread(state, new Set([9, 12]))).toBe(1);
            expect(visibleUnread(state, new Set([11, 12]))).toBe(0);
        },
    );

    it.concurrent('formats counts, capped at 99+', ({ expect }) => {
        expect(formatUnread(0)).toBe('0');
        expect(formatUnread(99)).toBe('99');
        expect(formatUnread(100)).toBe('99+');
    });

    describe.concurrent('applyMessageCreated()', () => {
        it.concurrent('counts a message by someone else', ({ expect }) => {
            const { stale, unread } = applyMessageCreated(state, msg(), ME);
            expect(stale).toBe(false);
            expect(unread).toMatchObject({
                last_seq: 13,
                mentions: 0,
                unread: 3,
            });
        });

        it.concurrent(
            'counts mentions of me, @channel and @here',
            ({ expect }) => {
                for (const m of [
                    { mentions: [ME] },
                    { mention_channel: true },
                    { mention_here: true },
                ]) {
                    expect(
                        applyMessageCreated(state, msg(m), ME).unread.mentions,
                    ).toBe(1);
                }
                expect(
                    applyMessageCreated(state, msg({ mentions: ['x'] }), ME)
                        .unread.mentions,
                ).toBe(0);
            },
        );

        it.concurrent('marks read up to my own message', ({ expect }) => {
            const { unread } = applyMessageCreated(
                state,
                msg({ author: ME }),
                ME,
            );
            expect(unread).toMatchObject({ last_read_seq: 13, unread: 2 });
        });

        it.concurrent('skips system and deleted messages', ({ expect }) => {
            for (const m of [{ kind: 'system' }, { deleted_at: 'x' }]) {
                expect(
                    applyMessageCreated(state, msg(m), ME).unread.unread,
                ).toBe(2);
            }
        });

        it.concurrent('stops at the cap', ({ expect }) => {
            const full = { ...state, mentions: 100, unread: 100 };
            const { unread } = applyMessageCreated(
                full,
                msg({ mention_here: true }),
                ME,
            );
            expect(unread).toMatchObject({ mentions: 100, unread: 100 });
        });

        it.concurrent('makes a reply by someone else stale', ({ expect }) => {
            const reply = msg({ thread_root: 'r' });
            expect(applyMessageCreated(state, reply, ME)).toMatchObject({
                stale: true,
                unread: { unread: 2 },
            });
            expect(
                applyMessageCreated(state, { ...reply, author: ME }, ME).stale,
            ).toBe(false);
        });
    });

    describe.concurrent('applyMessageDeleted()', () => {
        it.concurrent(
            'is stale only for an unread message by someone else',
            ({ expect }) => {
                expect(
                    applyMessageDeleted(state, msg({ seq: 11 }), ME).stale,
                ).toBe(true);
                expect(
                    applyMessageDeleted(state, msg({ seq: 9 }), ME).stale,
                ).toBe(false);
                expect(
                    applyMessageDeleted(state, msg({ author: ME, seq: 11 }), ME)
                        .stale,
                ).toBe(false);
            },
        );
    });

    describe.concurrent('applyRead()', () => {
        it.concurrent(
            'clears the counts when read to the end',
            ({ expect }) => {
                expect(applyRead({ ...state, mentions: 1 }, 12)).toEqual({
                    stale: false,
                    unread: {
                        ...state,
                        last_read_seq: 12,
                        mentions: 0,
                        unread: 0,
                    },
                });
            },
        );

        it.concurrent('is stale when read part of the way', ({ expect }) => {
            expect(applyRead(state, 11)).toEqual({
                stale: true,
                unread: { ...state, last_read_seq: 11 },
            });
        });

        it.concurrent('never moves back', ({ expect }) => {
            expect(applyRead(state, 5)).toEqual({
                stale: false,
                unread: state,
            });
        });
    });

    it.concurrent('tells muted chats', ({ expect }) => {
        const now = new Date('2026-06-01T12:00:00Z');
        expect(isMuted(undefined, now)).toBe(false);
        expect(isMuted({ notify: 'all' }, now)).toBe(false);
        expect(isMuted({ notify: 'none' }, now)).toBe(true);
        expect(isMuted({ muted: true, notify: 'all' }, now)).toBe(true);
        expect(isMuted({ muted: false, notify: 'all' }, now)).toBe(false);
        expect(
            isMuted(
                {
                    muted: true,
                    muted_until: '2026-06-01T13:00:00Z',
                    notify: 'all',
                },
                now,
            ),
        ).toBe(true);
        expect(
            isMuted(
                {
                    muted: true,
                    muted_until: '2026-06-01T11:00:00Z',
                    notify: 'all',
                },
                now,
            ),
        ).toBe(false);
    });
});

describe.concurrent('chatBadgeCount', () => {
    const counts: IChatUnread = {
        ...state,
        mentions: 1,
        threads: 2,
        unread: 4,
    };
    const all = { muted: false, notify: 'all' };

    it('counts unread messages and followed threads', ({ expect }) => {
        expect(chatBadgeCount(counts, all)).toBe(6);
        expect(chatBadgeCount(counts, undefined)).toBe(6);
    });

    it('counts mentions only when notified of mentions', ({ expect }) => {
        expect(chatBadgeCount(counts, { ...all, notify: 'mentions' })).toBe(3);
    });

    it('counts nothing muted, off or archived', ({ expect }) => {
        expect(chatBadgeCount(counts, { ...all, muted: true })).toBe(0);
        expect(chatBadgeCount(counts, { ...all, notify: 'none' })).toBe(0);
        expect(chatBadgeCount(counts, all, { archived: true })).toBe(0);
    });

    it('counts again once a timed mute is over', ({ expect }) => {
        const until = {
            ...all,
            muted: true,
            muted_until: '2026-01-02T00:00:00Z',
        };
        expect(
            chatBadgeCount(counts, until, { now: new Date('2026-01-01') }),
        ).toBe(0);
        expect(
            chatBadgeCount(counts, until, { now: new Date('2026-01-03') }),
        ).toBe(6);
    });

    it('leaves out the reactions of a private chat', ({ expect }) => {
        // Seq 11 is a reaction, unread; seq 9 was read already.
        expect(
            chatBadgeCount(counts, all, { reactions: new Set([9, 11]) }),
        ).toBe(5);
    });
});

describe.concurrent('messageNotice', () => {
    const all = { muted: false, notify: 'all' };
    const mentions = { muted: false, notify: 'mentions' };

    it('tells of a message by someone else', ({ expect }) => {
        expect(messageNotice(msg(), ME, all)).toBe('yes');
    });

    it('never tells of the member’s own messages', ({ expect }) => {
        expect(messageNotice(msg({ author: ME }), ME, all)).toBe('no');
        expect(messageNotice(msg({ author: null }), ME, all)).toBe('no');
    });

    it('never tells of deleted or system messages', ({ expect }) => {
        expect(messageNotice(msg({ deleted_at: '2026-01-01' }), ME, all)).toBe(
            'no',
        );
        expect(messageNotice(msg({ kind: 'system' }), ME, all)).toBe('no');
    });

    it('never tells in a muted chat', ({ expect }) => {
        expect(messageNotice(msg(), ME, { ...all, muted: true })).toBe('no');
        expect(messageNotice(msg(), ME, { ...all, notify: 'none' })).toBe('no');
        expect(
            messageNotice(msg({ mentions: [ME] }), ME, { ...all, muted: true }),
        ).toBe('no');
    });

    it('tells of mentions only when notified of mentions', ({ expect }) => {
        expect(messageNotice(msg(), ME, mentions)).toBe('no');
        expect(messageNotice(msg({ mentions: [ME] }), ME, mentions)).toBe(
            'yes',
        );
        expect(
            messageNotice(msg({ mention_channel: true }), ME, mentions),
        ).toBe('yes');
        expect(messageNotice(msg({ mention_here: true }), ME, mentions)).toBe(
            'yes',
        );
        expect(messageNotice(msg({ mentions: ['other'] }), ME, mentions)).toBe(
            'no',
        );
    });

    it('tells of a thread reply if followed or mentioned', ({ expect }) => {
        const reply = msg({ thread_root: 'root' });
        expect(messageNotice(reply, ME, all)).toBe('if-following');
        expect(messageNotice({ ...reply, mentions: [ME] }, ME, all)).toBe(
            'yes',
        );
        expect(messageNotice(reply, ME, mentions)).toBe('no');
    });
});
