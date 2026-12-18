import {
    applyMessageCreated,
    applyMessageDeleted,
    applyRead,
    formatUnread,
    isMuted,
    type IChatUnread,
    type IUnreadMessage,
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
