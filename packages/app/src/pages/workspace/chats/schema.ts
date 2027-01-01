import type { DateTime } from '@busypeople/lib/time/types';
import type {
    ChatsPatchChatInput,
    ChatsPostChatInput,
    ChatsPostMessageInputPoll,
} from '@busypeople/server/client/api';
import {
    zChatsPatchChatInput,
    zChatsPostChatInput,
} from '@busypeople/server/zod/zod.gen';

import * as z from 'zod';

/** Longest channel name (the server's limit for channels). */
const CHANNEL_NAME_MAX = 80;

const channelName = z.string().trim().min(1).max(CHANNEL_NAME_MAX);

/**
 * The new channel form. `bots` are the ids of the bots picked, even those
 * removed since: one left in `members` can't be in a private channel.
 */
export function channelSchema(messages: { botInPrivate: string }) {
    return zChatsPostChatInput
        .pick({ description: true, members: true, members_can_invite: true })
        .extend({
            bots: z.array(z.string()),
            description: z.string().max(4096),
            members: z.array(z.uuid()).max(500),
            members_can_invite: z.boolean(),
            name: channelName,
            visibility: z.enum(['public', 'closed', 'private']),
        })
        .refine(
            (v) =>
                v.visibility !== 'private' ||
                !v.members.some((id) => v.bots.includes(id)),
            {
                message: messages.botInPrivate,
                path: ['members'],
                // Said even while the name is still missing.
                when: () => true,
            },
        );
}
export type ChannelValues = z.infer<ReturnType<typeof channelSchema>>;

export const channelDefaults: ChannelValues = {
    bots: [],
    description: '',
    members: [],
    members_can_invite: false,
    name: '',
    visibility: 'public',
};

/** The request creating a channel from the form. */
export function toChannelInput(values: ChannelValues): ChatsPostChatInput {
    const description = values.description.trim();
    return {
        ...(description ? { description } : {}),
        kind: 'channel',
        members: values.members,
        members_can_invite: values.members_can_invite,
        name: values.name.trim(),
        visibility: values.visibility,
    };
}

/**
 * The new group form. `maxMembers` is the workspace's limit, creator
 * included: at least two other people, at most `maxMembers - 1`.
 */
export function groupSchema(
    maxMembers: number,
    messages: { tooFew: string; tooMany: string },
) {
    return z.object({
        members: z
            .array(z.uuid())
            .min(2, { message: messages.tooFew })
            .max(maxMembers - 1, { message: messages.tooMany }),
        name: z.string().trim().max(CHANNEL_NAME_MAX),
    });
}
export type GroupValues = z.infer<ReturnType<typeof groupSchema>>;

export const groupDefaults: GroupValues = { members: [], name: '' };

/** The request creating a group from the form. */
export function toGroupInput(values: GroupValues): ChatsPostChatInput {
    const name = values.name.trim();
    return {
        kind: 'group',
        members: values.members,
        ...(name ? { name } : {}),
    };
}

/**
 * The chat settings form: a channel needs a name, a group may have none.
 * Visibility and "members can invite" only apply to channels.
 */
export function settingsSchema(kind: 'channel' | 'group') {
    return zChatsPatchChatInput
        .pick({ members_can_invite: true, visibility: true })
        .extend({
            description: z.string().max(4096),
            members_can_invite: z.boolean(),
            name:
                kind === 'channel'
                    ? channelName
                    : z.string().trim().max(CHANNEL_NAME_MAX),
            visibility: z.enum(['public', 'closed', 'private']),
        });
}
export type SettingsValues = z.infer<ReturnType<typeof settingsSchema>>;

/** The form's values for a chat. */
export function toSettingsValues(chat: {
    description?: string;
    members_can_invite: boolean;
    name?: string;
    visibility: 'closed' | 'private' | 'public';
}): SettingsValues {
    return {
        description: chat.description ?? '',
        members_can_invite: chat.members_can_invite,
        name: chat.name ?? '',
        visibility: chat.visibility,
    };
}

/** The request saving what changed; `null` when nothing did. */
export function toSettingsPatch(
    initial: SettingsValues,
    values: SettingsValues,
): ChatsPatchChatInput | null {
    const patch: ChatsPatchChatInput = {};
    const name = values.name.trim();
    const description = values.description.trim();
    if (name !== initial.name) patch.name = name;
    if (description !== initial.description) patch.description = description;
    if (values.visibility !== initial.visibility) {
        patch.visibility = values.visibility;
    }
    if (values.members_can_invite !== initial.members_can_invite) {
        patch.members_can_invite = values.members_can_invite;
    }
    return Object.keys(patch).length ? patch : null;
}

/** A poll's options: 2 to 20, of 200 characters at most (the server's). */
const POLL_OPTIONS_MIN = 2;
const POLL_OPTIONS_MAX = 20;
const POLL_OPTION_MAX = 200;

/** How long a new poll stays open. */
const POLL_DURATIONS = ['never', '1h', '1d', '3d', '1w', 'custom'] as const;
type PollDuration = (typeof POLL_DURATIONS)[number];

const DURATION_HOURS: Record<
    Exclude<PollDuration, 'custom' | 'never'>,
    number
> = {
    '1d': 24,
    '1h': 1,
    '1w': 24 * 7,
    '3d': 24 * 3,
};

/** Options a poll may have. */
export const POLL_LIMITS = { max: POLL_OPTIONS_MAX, min: POLL_OPTIONS_MIN };

/**
 * The new poll form: a question (a message body, so at most
 * `maxLength`), 2 to 20 different options (others may add more, up to
 * 20), single or multiple choice,
 * anonymous or not, and how long it stays open: a duration, or a date and
 * time to choose (in the future).
 */
export function pollSchema(
    maxLength: number,
    messages: { duplicate: string; past: string },
    now: () => Date = () => new Date(),
) {
    return z
        .object({
            anonymous: z.boolean(),
            closes: z.enum(POLL_DURATIONS),
            closesAt: z.custom<DateTime>().nullable(),
            multiple: z.boolean(),
            openOptions: z.boolean(),
            options: z
                .array(
                    z.object({
                        text: z.string().trim().min(1).max(POLL_OPTION_MAX),
                    }),
                )
                .min(POLL_OPTIONS_MIN)
                .max(POLL_OPTIONS_MAX),
            question: z.string().trim().min(1).max(maxLength),
        })
        .superRefine((values, ctx) => {
            if (values.closes === 'custom') {
                if (!values.closesAt) {
                    ctx.addIssue({
                        code: 'invalid_type',
                        expected: 'date',
                        input: undefined,
                        path: ['closesAt'],
                    });
                } else if (values.closesAt.toMillis() <= now().getTime()) {
                    ctx.addIssue({
                        code: 'custom',
                        message: messages.past,
                        path: ['closesAt'],
                    });
                }
            }
            const seen = new Set<string>();
            values.options.forEach((option, index) => {
                const key = option.text.trim().toLowerCase();
                if (!key) return;
                if (seen.has(key)) {
                    ctx.addIssue({
                        code: 'custom',
                        message: messages.duplicate,
                        path: ['options', index, 'text'],
                    });
                }
                seen.add(key);
            });
        });
}
export type PollValues = z.infer<ReturnType<typeof pollSchema>>;

export const pollDefaults: PollValues = {
    anonymous: false,
    closes: 'never',
    closesAt: null,
    multiple: false,
    openOptions: false,
    options: [{ text: '' }, { text: '' }],
    question: '',
};

/** The question and the poll to send, from the form. */
export function toPollInput(
    values: PollValues,
    now: Date = new Date(),
): { poll: ChatsPostMessageInputPoll; question: string } {
    let closesAt: null | string = null;
    if (values.closes === 'custom') {
        closesAt = values.closesAt?.toUTC().toISO() ?? null;
    } else if (values.closes !== 'never') {
        closesAt = new Date(
            now.getTime() + DURATION_HOURS[values.closes] * 3_600_000,
        ).toISOString();
    }
    return {
        poll: {
            anonymous: values.anonymous,
            closes_at: closesAt,
            multiple: values.multiple,
            open_options: values.openOptions,
            options: values.options.map((o) => o.text.trim()),
        },
        question: values.question.trim(),
    };
}

/** Words a search takes at most (the server's limit). */
const SEARCH_WORDS_MAX = 10;

/**
 * The message search form: words (up to 10), a chat to search in (`all`
 * for every one), and the order of the results.
 */
export function searchSchema(messages: { tooManyWords: string }) {
    return z.object({
        chat: z.string(),
        q: z
            .string()
            .trim()
            .min(1)
            .refine(
                (q) => q.split(/\s+/).length <= SEARCH_WORDS_MAX,
                messages.tooManyWords,
            ),
        sort: z.enum(['recent', 'relevant']),
    });
}
export type SearchValues = z.infer<ReturnType<typeof searchSchema>>;

/** The form's values from the page's URL parameters. */
export function toSearchValues(params: URLSearchParams): SearchValues {
    return {
        chat: params.get('chat') || 'all',
        q: params.get('q') ?? '',
        sort: params.get('sort') === 'relevant' ? 'relevant' : 'recent',
    };
}
