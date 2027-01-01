import {
    channelDefaults,
    channelSchema,
    groupSchema,
    pollDefaults,
    pollSchema,
    searchSchema,
    settingsSchema,
    toChannelInput,
    toGroupInput,
    toPollInput,
    toSearchValues,
    toSettingsPatch,
    toSettingsValues,
} from '@busypeople/app/pages/workspace/chats/schema';
import { DateTime } from '@busypeople/lib/time/types';

import { describe, it } from 'vitest';

const A = '019dc42a-dcd6-71e8-b8bc-2237aaca3dc1';
const B = '019dc42a-dcd6-71e8-b8bc-2237aaca3dc2';
const C = '019dc42a-dcd6-71e8-b8bc-2237aaca3dc3';
const channel = channelSchema({ botInPrivate: 'bot' });
const messages = { tooFew: 'few', tooMany: 'many' };

describe.concurrent('@busypeople/app/pages/workspace/chats/schema', () => {
    describe.concurrent('channels', () => {
        it.concurrent('needs a name of 80 characters at most', ({ expect }) => {
            expect(channel.safeParse(channelDefaults).success).toBe(false);
            expect(
                channel.safeParse({ ...channelDefaults, name: '   ' }).success,
            ).toBe(false);
            expect(
                channel.safeParse({
                    ...channelDefaults,
                    name: 'x'.repeat(81),
                }).success,
            ).toBe(false);
            expect(
                channel.safeParse({ ...channelDefaults, name: 'general' })
                    .success,
            ).toBe(true);
        });

        it.concurrent('refuses a bot in a private one only', ({ expect }) => {
            const parse = (
                visibility: 'closed' | 'private' | 'public',
                members = [A, B],
            ) =>
                channel.safeParse({
                    ...channelDefaults,
                    bots: [B],
                    members,
                    name: 'general',
                    visibility,
                });
            expect(parse('public').success).toBe(true);
            expect(parse('closed').success).toBe(true);
            expect(parse('private').error?.issues).toMatchObject([
                { message: 'bot', path: ['members'] },
            ]);
            // Picked, then removed.
            expect(parse('private', [A]).success).toBe(true);
        });

        it.concurrent('builds the request, trimmed', ({ expect }) => {
            expect(
                toChannelInput({
                    ...channelDefaults,
                    bots: [A],
                    description: '  ',
                    members: [A],
                    name: ' general ',
                    visibility: 'closed',
                }),
            ).toEqual({
                kind: 'channel',
                members: [A],
                members_can_invite: false,
                name: 'general',
                visibility: 'closed',
            });
        });
    });

    describe.concurrent('groups', () => {
        it.concurrent('needs two to max - 1 other people', ({ expect }) => {
            const schema = groupSchema(3, messages);
            const parse = (members: string[]) =>
                schema.safeParse({ members, name: '' });
            expect(parse([A]).error?.issues[0]?.message).toBe('few');
            expect(parse([A, B]).success).toBe(true);
            expect(parse([A, B, C]).error?.issues[0]?.message).toBe('many');
        });

        it.concurrent('leaves out an empty name', ({ expect }) => {
            expect(toGroupInput({ members: [A, B], name: ' ' })).toEqual({
                kind: 'group',
                members: [A, B],
            });
            expect(
                toGroupInput({
                    members: [A, B],
                    name: ' Team ',
                }),
            ).toEqual({
                kind: 'group',
                members: [A, B],
                name: 'Team',
            });
        });
    });

    describe.concurrent('settings', () => {
        const chat = {
            description: 'About',
            members_can_invite: false,
            name: 'general',
            visibility: 'public' as const,
        };

        it.concurrent('needs a name for channels only', ({ expect }) => {
            const values = { ...toSettingsValues(chat), name: '' };
            expect(settingsSchema('channel').safeParse(values).success).toBe(
                false,
            );
            expect(settingsSchema('group').safeParse(values).success).toBe(
                true,
            );
        });

        it.concurrent('sends only what changed', ({ expect }) => {
            const initial = toSettingsValues(chat);
            expect(toSettingsPatch(initial, initial)).toBe(null);
            expect(
                toSettingsPatch(initial, {
                    ...initial,
                    description: ' About ',
                    members_can_invite: true,
                    name: ' news ',
                }),
            ).toEqual({ members_can_invite: true, name: 'news' });
            expect(
                toSettingsPatch(initial, { ...initial, visibility: 'closed' }),
            ).toEqual({ visibility: 'closed' });
        });
    });

    describe.concurrent('polls', () => {
        const now = new Date('2026-06-01T12:00:00Z');
        const schema = pollSchema(
            100,
            { duplicate: 'twice', past: 'past' },
            () => now,
        );
        const valid = {
            ...pollDefaults,
            options: [{ text: 'Yes' }, { text: 'No' }],
            question: 'Ship it?',
        };

        it.concurrent('takes 2 to 20 different options', ({ expect }) => {
            expect(schema.safeParse(valid).success).toBe(true);
            expect(
                schema.safeParse({ ...valid, options: [{ text: 'Yes' }] })
                    .success,
            ).toBe(false);
            const many = Array.from({ length: 21 }, (_, i) => ({
                text: `${i}`,
            }));
            expect(schema.safeParse({ ...valid, options: many }).success).toBe(
                false,
            );
            const twice = schema.safeParse({
                ...valid,
                options: [{ text: 'Yes' }, { text: ' yes ' }],
            });
            expect(twice.error?.issues[0]).toMatchObject({
                message: 'twice',
                path: ['options', 1, 'text'],
            });
        });

        it.concurrent('needs a question within the length', ({ expect }) => {
            expect(schema.safeParse({ ...valid, question: '  ' }).success).toBe(
                false,
            );
            expect(
                schema.safeParse({ ...valid, question: 'x'.repeat(101) })
                    .success,
            ).toBe(false);
        });

        it.concurrent('takes a closing date in the future', ({ expect }) => {
            const custom = { ...valid, closes: 'custom' as const };
            expect(schema.safeParse(custom).error?.issues[0]?.path).toEqual([
                'closesAt',
            ]);
            expect(
                schema.safeParse({
                    ...custom,
                    closesAt: DateTime.fromISO('2026-06-01T11:00:00Z'),
                }).error?.issues[0]?.message,
            ).toBe('past');
            const later = DateTime.fromISO('2026-06-03T09:30:00Z');
            expect(
                schema.safeParse({ ...custom, closesAt: later }).success,
            ).toBe(true);
            expect(
                toPollInput({ ...custom, closesAt: later }, now).poll.closes_at,
            ).toBe('2026-06-03T09:30:00.000Z');
        });

        it.concurrent('builds the poll to send', ({ expect }) => {
            expect(
                toPollInput(
                    {
                        ...valid,
                        closes: '1d',
                        multiple: true,
                        options: [{ text: ' Yes ' }, { text: 'No' }],
                    },
                    now,
                ),
            ).toEqual({
                poll: {
                    anonymous: false,
                    closes_at: '2026-06-02T12:00:00.000Z',
                    multiple: true,
                    open_options: false,
                    options: ['Yes', 'No'],
                },
                question: 'Ship it?',
            });
            expect(toPollInput(valid, now).poll.closes_at).toBeNull();
        });
    });

    describe.concurrent('search', () => {
        const schema = searchSchema({ tooManyWords: 'too many' });

        it.concurrent('takes 1 to 10 words', ({ expect }) => {
            const values = { chat: 'all', q: 'réu plan', sort: 'recent' };
            expect(schema.safeParse(values).success).toBe(true);
            expect(schema.safeParse({ ...values, q: '  ' }).success).toBe(
                false,
            );
            expect(
                schema.safeParse({ ...values, q: 'a b c d e f g h i j k' })
                    .error?.issues[0]?.message,
            ).toBe('too many');
        });

        it.concurrent('reads the URL', ({ expect }) => {
            expect(
                toSearchValues(new URLSearchParams('q=plan&sort=relevant')),
            ).toEqual({ chat: 'all', q: 'plan', sort: 'relevant' });
            expect(toSearchValues(new URLSearchParams('sort=bad'))).toEqual({
                chat: 'all',
                q: '',
                sort: 'recent',
            });
        });
    });
});
