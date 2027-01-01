import {
    commandQuery,
    decodeMentions,
    emojiQuery,
    encodeMentions,
    isDimmed,
    mentionQuery,
    mentionedIds,
    mentionedOutside,
    messagePermissions,
    messagePreview,
    startsGroup,
} from '@busypeople/lib/chats/messages';
import type {
    ChatsChatOutput as Chat,
    ChatsMessageOutput as Message,
} from '@busypeople/server/client/api';

import { describe, expect, it } from 'vitest';

const ANN = '0190a0e0-0000-7000-8000-00000000000a';
const ANNA = '0190a0e0-0000-7000-8000-00000000000b';

const message = (m: Partial<Message> = {}): Message => ({
    author: 'ann',
    body: 'hi',
    chat: 'c',
    created_at: '2026-06-01T12:00:00Z',
    id: 'm',
    kind: 'text',
    seq: 1,
    via_app: null,
    ...m,
});

const chat = (role: 'admin' | 'member'): Chat =>
    ({
        id: 'c',
        kind: 'channel',
        membership: { role, user: 'me' },
    }) as Chat;

describe('messages', () => {
    it.concurrent(
        'groups messages of one author close in time',
        ({ expect }) => {
            const first = message();
            expect(startsGroup(undefined, first)).toBe(true);
            expect(
                startsGroup(
                    first,
                    message({ created_at: '2026-06-01T12:04:00Z' }),
                ),
            ).toBe(false);
            expect(
                startsGroup(
                    first,
                    message({ created_at: '2026-06-01T12:06:00Z' }),
                ),
            ).toBe(true);
            expect(startsGroup(first, message({ author: 'bob' }))).toBe(true);
            expect(
                startsGroup(first, message({ author: null, kind: 'system' })),
            ).toBe(true);
        },
    );

    it.concurrent(
        'splits a group where an AI app takes over, when shown',
        ({ expect }) => {
            const first = message();
            const claude = { id: 'c1', logo_uri: null, name: 'Claude' };
            const withApp = message({
                created_at: '2026-06-01T12:01:00Z',
                via_app: claude,
            });
            expect(startsGroup(first, withApp, true)).toBe(true);
            expect(startsGroup(withApp, { ...withApp, id: 'm2' }, true)).toBe(
                false,
            );
            // Not shown: grouped as before.
            expect(startsGroup(first, withApp)).toBe(false);
        },
    );

    it.concurrent('lets authors edit and admins delete', ({ expect }) => {
        const me = { id: 'me', workspaceAdmin: false, write: true };
        const mine = message({ author: 'me', edited_at: 'x' });
        expect(messagePermissions(mine, chat('member'), me)).toMatchObject({
            delete: true,
            edit: true,
            history: true,
        });
        expect(
            messagePermissions(mine, chat('member'), { ...me, write: false }),
        ).toMatchObject({ delete: false, edit: false });
        expect(messagePermissions(message(), chat('member'), me)).toEqual({
            act: true,
            addOption: false,
            closePoll: false,
            delete: false,
            edit: false,
            history: false,
            pin: true,
            quote: true,
            react: true,
            thread: true,
            vote: false,
        });
        expect(
            messagePermissions(message({ edited_at: 'x' }), chat('admin'), me),
        ).toMatchObject({ delete: true, edit: false, history: true });
        const deleted = message({ deleted_at: 'y', edited_at: 'x' });
        expect(messagePermissions(deleted, chat('admin'), me).history).toBe(
            false,
        );
        expect(
            messagePermissions(deleted, chat('member'), {
                ...me,
                workspaceAdmin: true,
            }).history,
        ).toBe(true);
        expect(
            messagePermissions(message({ kind: 'system' }), chat('admin'), me)
                .delete,
        ).toBe(false);
    });

    it.concurrent('refuses every write outside working hours', ({ expect }) => {
        const me = {
            id: ANN,
            outsideWorkHours: true,
            workspaceAdmin: true,
            write: false,
        };
        const mine = message({ author: ANN, edited_at: 'x' });
        expect(messagePermissions(mine, chat('admin'), me)).toMatchObject({
            delete: false,
            edit: false,
            history: true,
            pin: false,
            react: false,
            thread: false,
        });
        expect(messagePermissions(message(), chat('admin'), me).delete).toBe(
            false,
        );
    });

    it.concurrent('writes nothing to a bot that only sends', ({ expect }) => {
        const me = {
            botOnlySends: true,
            id: ANN,
            workspaceAdmin: false,
            write: true,
        };
        const kept = { act: true, pin: true, quote: false, react: true };
        expect(messagePermissions(message(), chat('member'), me)).toMatchObject(
            { ...kept, thread: false },
        );
        // Their own, from before: deleted, not changed.
        expect(
            messagePermissions(message({ author: ANN }), chat('member'), me),
        ).toMatchObject({ ...kept, delete: true, edit: false });
    });

    it.concurrent('lets members react, pin, quote and reply', ({ expect }) => {
        const me = { id: 'me', workspaceAdmin: false, write: true };
        const reply = message({ thread_root: 'root' });
        expect(messagePermissions(reply, chat('member'), me).thread).toBe(
            false,
        );
        const system = message({ author: null, kind: 'system' });
        expect(messagePermissions(system, chat('member'), me)).toMatchObject({
            pin: false,
            quote: false,
            react: false,
            thread: false,
        });
        const privateChat = {
            ...chat('member'),
            visibility: 'private',
        } as Chat;
        // Reactions travel inside encrypted messages there.
        expect(messagePermissions(message(), privateChat, me).react).toBe(true);
        expect(
            messagePermissions(message(), chat('member'), {
                ...me,
                write: false,
            }),
        ).toMatchObject({ pin: false, quote: false, react: false });
    });

    it.concurrent('lets the author and admins close a poll', ({ expect }) => {
        const me = { id: 'me', workspaceAdmin: false, write: true };
        const poll = (author: string, closed = false, open = false) =>
            message({
                author,
                kind: 'poll',
                poll: {
                    anonymous: false,
                    closed,
                    multiple: false,
                    open_options: open,
                    options: Array.from({ length: open ? 20 : 2 }, (_, i) => ({
                        text: `${i}`,
                        votes: 0,
                    })),
                },
            });
        expect(
            messagePermissions(poll('me'), chat('member'), me).closePoll,
        ).toBe(true);
        expect(
            messagePermissions(poll('ann'), chat('member'), me).closePoll,
        ).toBe(false);
        expect(
            messagePermissions(poll('ann'), chat('admin'), me).closePoll,
        ).toBe(true);
        expect(
            messagePermissions(poll('me', true), chat('admin'), me).closePoll,
        ).toBe(false);
        // Anyone votes while it's open.
        expect(messagePermissions(poll('ann'), chat('member'), me).vote).toBe(
            true,
        );
        expect(
            messagePermissions(poll('ann', true), chat('member'), me).vote,
        ).toBe(false);
        // Options are added only when its author allows, up to 20.
        expect(
            messagePermissions(poll('ann'), chat('member'), me).addOption,
        ).toBe(false);
        expect(
            messagePermissions(poll('ann', false, true), chat('member'), me)
                .addOption,
        ).toBe(false);
        const open = poll('ann', false, true);
        open.poll!.options.pop();
        expect(messagePermissions(open, chat('member'), me).addOption).toBe(
            true,
        );
    });

    it.concurrent('encodes and decodes mentions', ({ expect }) => {
        const picks = [
            { id: ANN, label: 'Ann' },
            { id: ANNA, label: 'Ann Lee' },
        ];
        const body = encodeMentions('Hi @Ann Lee and @Ann, @Annie', picks);
        expect(body).toBe(`Hi <@${ANNA}> and <@${ANN}>, @Annie`);
        expect(mentionedIds(`${body} <@${ANN}>`)).toEqual([ANNA, ANN]);
        const labels: Record<string, string> = {
            [ANN]: 'Ann',
            [ANNA]: 'Ann Lee',
        };
        expect(decodeMentions(body, (id) => labels[id])).toEqual({
            picks: [
                { id: ANNA, label: 'Ann Lee' },
                { id: ANN, label: 'Ann' },
            ],
            text: 'Hi @Ann Lee and @Ann, @Annie',
        });
    });

    it.concurrent('finds the mention being typed', ({ expect }) => {
        expect(mentionQuery('Hi @an', 6)).toEqual({ query: 'an', start: 3 });
        expect(mentionQuery('@', 1)).toEqual({ query: '', start: 0 });
        expect(mentionQuery('mail@an', 7)).toBeNull();
        expect(mentionQuery('Hi @an x', 8)).toBeNull();
        expect(mentionQuery('Hi @an x', 6)).toEqual({ query: 'an', start: 3 });
    });

    it.concurrent('finds the emoji shortcode being typed', ({ expect }) => {
        expect(emojiQuery('Bravo :ta', 9)).toEqual({ query: 'ta', start: 6 });
        expect(emojiQuery(':+1', 3)).toEqual({ query: '+1', start: 0 });
        // One letter isn't enough, and a time isn't a shortcode.
        expect(emojiQuery('Bravo :t', 8)).toBeNull();
        expect(emojiQuery('at 10:30', 8)).toBeNull();
        expect(emojiQuery('done :tada: ', 12)).toBeNull();
    });
});

describe('commandQuery', () => {
    it('reads a command at the start, before its first space', () => {
        expect(commandQuery('/rem', 4)).toEqual({ query: 'rem', start: 0 });
        expect(commandQuery('/', 1)).toEqual({ query: '', start: 0 });
        expect(commandQuery('/remindme call', 14)).toBeNull();
        expect(commandQuery('hi /rem', 7)).toBeNull();
        expect(commandQuery('/Rem', 4)).toEqual({ query: 'rem', start: 0 });
    });
});

describe('mentionedOutside', () => {
    const ann = '01a21734-fba1-7be6-9900-abf593949207';
    const bob = '01a21734-fba1-7be6-9900-abf593949208';
    const me = '019dc44c-889e-7f73-8730-b214472da99c';

    it('keeps the people mentioned who are not members, once each', () => {
        expect(
            mentionedOutside(
                `Hi <@${ann}>, <@${bob}> and <@${ann}> again, <@${me}> and @here`,
                me,
                new Set([bob]),
            ),
        ).toEqual([ann]);
    });

    it('finds nobody without mentions or when all are in', () => {
        expect(mentionedOutside('Hello', me, new Set())).toEqual([]);
        expect(mentionedOutside(`<@${ann}>`, me, new Set([ann]))).toEqual([]);
    });
});

describe('messagePreview', () => {
    const ADA = '01900000-0000-7000-8000-0000000000a1';
    const nameOf = (id: string) => (id === ADA ? 'Ada' : 'Someone');

    it.for<[string, string]>([
        [`Hi <@${ADA}>, see **this**`, 'Hi @Ada, see this'],
        [
            '[the specs](https://example.com/specs) are _ready_',
            'the specs are ready',
        ],
        ['<https://example.com>', 'https://example.com'],
        ['> quoted\n- item one\n- item two', 'quoted item one item two'],
        ['```ts\nconst a = 1;\n```', 'const a = 1;'],
        [
            '`code` and ~~old~~ 🎉 :party-parrot:',
            'code and old 🎉 :party-parrot:',
        ],
        ['snake_case_name stays', 'snake_case_name stays'],
    ])('%s → %s', ([body, expected]) => {
        expect(messagePreview(body, nameOf)).toBe(expected);
    });

    it('cuts a long text', () => {
        const preview = messagePreview('word '.repeat(100), nameOf, 20);
        expect(Array.from(preview)).toHaveLength(20);
        expect(preview.endsWith('…')).toBe(true);
    });
});

describe('isDimmed', () => {
    it('only takes true', () => {
        expect(isDimmed({ actions: [], dimmed: true })).toBe(true);
        for (const payload of [
            undefined,
            null,
            'dimmed',
            [],
            {},
            { dimmed: false },
            { dimmed: 'true' },
            { dimmed: 1 },
        ]) {
            expect(isDimmed(payload)).toBe(false);
        }
    });
});
