import {
    applyChatListEvent,
    chatSections,
    isDefaultChannel,
    isOrphanTopic,
    isSelfChat,
    type ChatList,
    sortChats,
} from '@busypeople/lib/chats/list';
import type { ChatsChatOutput as Chat } from '@busypeople/server/client/api';

import { describe, it } from 'vitest';

const ME = 'me';
const chat = (id: string, c: Partial<Chat> = {}): Chat => ({
    created_at: '2026-01-01T00:00:00Z',
    id,
    is_default: false,
    kind: 'channel',
    last_seq: 10,
    members_can_invite: false,
    members_count: 3,
    membership: {
        hidden: false,
        joined_at: '2026-01-01T00:00:00Z',
        last_read_seq: 10,
        muted: false,
        notify: 'all',
        role: 'member',
        user: ME,
    },
    messages_count: 5,
    state: 'open',
    updated_at: '2026-01-01T00:00:00Z',
    visibility: 'public',
    ...c,
});
const list = (...chats: Chat[]): ChatList =>
    new Map(chats.map((c) => [c.id, c]));

describe.concurrent('@busypeople/lib/chats/list', () => {
    it.concurrent('sorts by activity, then creation', ({ expect }) => {
        const sorted = sortChats([
            chat('a', { created_at: '2026-01-02T00:00:00Z' }),
            chat('b', { last_message_at: '2026-01-03T00:00:00Z' }),
            chat('c'),
        ]);
        expect(sorted.map((c) => c.id)).toEqual(['b', 'a', 'c']);
    });

    it.concurrent(
        'splits into sections, archived and muted apart',
        ({ expect }) => {
            const muted = {
                ...chat('x').membership!,
                muted: true,
            };
            const s = chatSections([
                chat('ch'),
                chat('gr', { kind: 'group' }),
                chat('dm', { kind: 'direct' }),
                chat('to', { kind: 'topic' }),
                chat('ar', { kind: 'group', state: 'archived' }),
                chat('mu', { membership: muted }),
                chat('am', { membership: muted, state: 'archived' }),
            ]);
            expect(
                Object.fromEntries(
                    Object.entries(s).map(([k, v]: [string, Chat[]]) => [
                        k,
                        v.map((c) => c.id),
                    ]),
                ),
            ).toEqual({
                archived: ['ar', 'am'],
                channels: ['ch'],
                direct: ['dm'],
                groups: ['gr'],
                muted: ['mu'],
                topics: ['to'],
            });
        },
    );

    it.concurrent(
        'tells the topic of a deleted task from the others',
        ({ expect }) => {
            const orphan = (c: Partial<Chat>) => isOrphanTopic(chat('a', c));
            expect(orphan({ kind: 'topic', state: 'archived' })).toBe(true);
            // Its task completed or archived.
            expect(orphan({ kind: 'topic', state: 'closed' })).toBe(false);
            expect(orphan({ kind: 'topic' })).toBe(false);
            expect(orphan({ state: 'archived' })).toBe(false);
        },
    );

    it.concurrent(
        'puts the default channel first among channels, even muted',
        ({ expect }) => {
            const muted = { ...chat('x').membership!, muted: true };
            const general = chat('general', {
                created_at: '2025-01-01T00:00:00Z',
                is_default: true,
                membership: muted,
            });
            const s = chatSections([
                chat('busy', { last_message_at: '2026-02-01T00:00:00Z' }),
                general,
            ]);
            expect(s.channels.map((c) => c.id)).toEqual(['general', 'busy']);
            expect(s.muted).toEqual([]);
            expect(isDefaultChannel(general)).toBe(true);
            expect(isDefaultChannel(chat('busy'))).toBe(false);
        },
    );

    it.concurrent('asks for new chats and chats I joined', ({ expect }) => {
        const l = list(chat('a'));
        expect(
            applyChatListEvent(l, 'b', { seq: 1, type: 'chat.created' }, ME),
        ).toEqual({ chats: l, refetch: 'b' });
        expect(
            applyChatListEvent(
                l,
                'b',
                { data: { users: [ME] }, seq: 1, type: 'member.joined' },
                ME,
            ).refetch,
        ).toBe('b');
    });

    it.concurrent('removes deleted chats and chats I left', ({ expect }) => {
        const l = list(chat('a'), chat('b'));
        expect([
            ...applyChatListEvent(
                l,
                'a',
                { type: 'chat.deleted' },
                ME,
            ).chats.keys(),
        ]).toEqual(['b']);
        expect([
            ...applyChatListEvent(
                l,
                'a',
                { data: { users: [ME] }, seq: 11, type: 'member.left' },
                ME,
            ).chats.keys(),
        ]).toEqual(['b']);
    });

    it.concurrent('counts members joining and leaving', ({ expect }) => {
        const l = list(chat('a'));
        const joined = applyChatListEvent(
            l,
            'a',
            { data: { users: ['x', 'y'] }, seq: 11, type: 'member.joined' },
            ME,
        ).chats;
        expect(joined.get('a')).toMatchObject({
            last_seq: 11,
            members_count: 5,
        });
        const left = applyChatListEvent(
            joined,
            'a',
            { data: { users: ['x'] }, seq: 12, type: 'member.left' },
            ME,
        ).chats;
        expect(left.get('a')?.members_count).toBe(4);
    });

    it.concurrent('applies chat updates', ({ expect }) => {
        const updated = applyChatListEvent(
            list(chat('a', { name: 'old' })),
            'a',
            {
                data: { name: 'new', state: 'archived', unknown: 1 },
                seq: 11,
                type: 'chat.updated',
            },
            ME,
        ).chats.get('a');
        expect(updated).toMatchObject({ name: 'new', state: 'archived' });
        expect(updated).not.toHaveProperty('unknown');
    });

    it.concurrent('closes then opens a direct chat again', ({ expect }) => {
        let l = list(
            chat('a', { kind: 'direct', peer: 'bot', visibility: 'closed' }),
        );
        const states = (['closed', 'open'] as const).map((state, index) => {
            l = applyChatListEvent(
                l,
                'a',
                { data: { state }, seq: 11 + index, type: 'chat.updated' },
                ME,
            ).chats;
            return l.get('a');
        });
        expect(states).toMatchObject([
            { last_seq: 11, peer: 'bot', state: 'closed' },
            { last_seq: 12, peer: 'bot', state: 'open' },
        ]);
    });

    it.concurrent(
        'moves the activity on main-timeline messages',
        ({ expect }) => {
            const l = list(chat('a'));
            const at = '2026-02-01T00:00:00Z';
            expect(
                applyChatListEvent(
                    l,
                    'a',
                    {
                        data: { created_at: at },
                        seq: 11,
                        type: 'message.created',
                    },
                    ME,
                ).chats.get('a'),
            ).toMatchObject({
                last_message_at: at,
                last_seq: 11,
                messages_count: 6,
            });
            expect(
                applyChatListEvent(
                    l,
                    'a',
                    {
                        data: { created_at: at, thread_root: 'r' },
                        seq: 11,
                        type: 'message.created',
                    },
                    ME,
                ).chats.get('a'),
            ).toMatchObject({ last_seq: 11, messages_count: 5 });
        },
    );

    it.concurrent(
        'brings back a hidden chat on a new message',
        ({ expect }) => {
            expect(
                applyChatListEvent(
                    list(),
                    'h',
                    { data: {}, seq: 3, type: 'message.created' },
                    ME,
                ).refetch,
            ).toBe('h');
        },
    );

    it.concurrent('follows my prefs from another device', ({ expect }) => {
        const l = list(chat('a'));
        const muted = applyChatListEvent(
            l,
            'a',
            {
                data: { hidden: false, notify: 'none', user: ME },
                type: 'member.updated',
            },
            ME,
        ).chats;
        expect(muted.get('a')?.membership?.notify).toBe('none');
        const hidden = applyChatListEvent(
            l,
            'a',
            {
                data: { hidden: true, notify: 'all', user: ME },
                type: 'member.updated',
            },
            ME,
        ).chats;
        expect(hidden.has('a')).toBe(false);
    });

    it.concurrent('drops a past mute end date', ({ expect }) => {
        const timed = applyChatListEvent(
            list(chat('a')),
            'a',
            {
                data: {
                    muted: true,
                    muted_until: '2026-06-01T13:00:00Z',
                    notify: 'all',
                    user: ME,
                },
                type: 'member.updated',
            },
            ME,
        ).chats;
        const forever = applyChatListEvent(
            timed,
            'a',
            {
                data: { muted: true, notify: 'all', user: ME },
                type: 'member.updated',
            },
            ME,
        ).chats;
        expect(forever.get('a')?.membership?.muted).toBe(true);
        expect(forever.get('a')?.membership?.muted_until).toBeNull();
    });

    it.concurrent('asks again when my role changes', ({ expect }) => {
        expect(
            applyChatListEvent(
                list(chat('a')),
                'a',
                {
                    data: { role: 'admin', users: [ME] },
                    seq: 11,
                    type: 'member.updated',
                },
                ME,
            ).refetch,
        ).toBe('a');
    });

    it.concurrent(
        'follows the group of private chats, and my confirmation',
        ({ expect }) => {
            const l = list(chat('p', { mls_epoch: 0, visibility: 'private' }));
            // Someone else added: the chat is at the next epoch.
            expect(
                applyChatListEvent(
                    l,
                    'p',
                    {
                        data: { confirmed: ['other'], epoch: 0 },
                        seq: 2,
                        type: 'mls.commit',
                    },
                    ME,
                ).chats.get('p')?.mls_epoch,
            ).toBe(1);
            // Me: no longer pending, read the chat again.
            expect(
                applyChatListEvent(
                    l,
                    'p',
                    {
                        data: { confirmed: [ME], epoch: 0 },
                        seq: 2,
                        type: 'mls.commit',
                    },
                    ME,
                ).refetch,
            ).toBe('p');
        },
    );

    it.concurrent(
        'follows a restarted group, and ignores an older generation',
        ({ expect }) => {
            const l = list(chat('p', { mls_epoch: 4, visibility: 'private' }));
            const applied = applyChatListEvent(
                l,
                'p',
                { data: { generation: 1 }, seq: 2, type: 'mls.reset' },
                ME,
            );
            const reset = applied.chats.get('p');
            expect(reset?.mls_generation).toBe(1);
            expect(reset?.mls_epoch).toBe(0);
            expect(applied.refetch).toBe('p');
            // A commit of the old generation moves nothing.
            const restarted = list(reset!);
            expect(
                applyChatListEvent(
                    restarted,
                    'p',
                    {
                        data: { confirmed: [], epoch: 4, generation: 0 },
                        seq: 3,
                        type: 'mls.commit',
                    },
                    ME,
                ).chats.get('p')?.mls_epoch,
            ).toBe(0);
        },
    );

    it.concurrent('tells the chat with oneself', ({ expect }) => {
        const dm = (id: string, peer: string) =>
            chat(id, { kind: 'direct', peer });
        expect(isSelfChat(dm('self', ME))).toBe(true);
        expect(isSelfChat(dm('a', 'other'))).toBe(false);
    });
});
