import type {
    ChatsChatOutput as Chat,
    ChatsMessageOutput as Message,
} from '@busypeople/server/client/api';

/** Messages of one author closer than this share a header. */
const GROUP_GAP_MS = 5 * 60_000;

/** `<@user-id>` tokens of a message body. */
const MENTION_TOKEN = /<@([0-9a-fA-F-]{36})>/g;

/** What the user may do with a message (§2.3 of the chats contract). */
export interface IMessagePermissions {
    /** Use the buttons of a bot's message that tell the bot. */
    act: boolean;
    /** Add an option to its poll (open to new options, not full). */
    addOption: boolean;
    /** Close its poll early. */
    closePoll: boolean;
    delete: boolean;
    edit: boolean;
    /** See its edit history. */
    history: boolean;
    /** Pin or unpin it. */
    pin: boolean;
    /** Quote it in a reply. */
    quote: boolean;
    /** React to it with an emoji. */
    react: boolean;
    /** Reply in its thread (start one). */
    thread: boolean;
    /** Vote in its poll, while open. */
    vote: boolean;
}

/** Options a poll has at most (the server's limit). */
const POLL_OPTIONS_MAX = 20;

/** A person mentioned in the composer: shown as `@label`, sent as `<@id>`. */
export interface IMentionPick {
    id: string;
    label: string;
}

/** Whether two dates (ISO 8601) fall on the same local day. */
export function sameDay(a: string, b: string): boolean {
    return new Date(a).toDateString() === new Date(b).toDateString();
}

/**
 * Whether a message starts a new group (shows its author and time): a new
 * author, a system message, another day, or a pause of 5 minutes; with
 * `byApp` (AI content shown), another AI app or none, so each run of
 * messages written with an app shows its mark.
 */
export function startsGroup(
    previous: Message | undefined,
    message: Message,
    byApp = false,
): boolean {
    if (!previous) return true;
    if (previous.kind === 'system' || message.kind === 'system') return true;
    if (!message.author || previous.author !== message.author) return true;
    if (
        byApp &&
        (previous.via_app?.id ?? previous.via_app?.name) !==
            (message.via_app?.id ?? message.via_app?.name)
    ) {
        return true;
    }
    if (!sameDay(previous.created_at, message.created_at)) return true;
    return (
        new Date(message.created_at).getTime() -
            new Date(previous.created_at).getTime() >
        GROUP_GAP_MS
    );
}

/**
 * What the user may do with a message (§2.3 and §3 of the chats contract),
 * in a chat they can write to:
 * - its author edits it; its author, chat admins and workspace admins
 *   delete it, close its poll, and see its edits (a deleted message's:
 *   workspace admins only);
 * - any member reacts (not in private chats), pins, quotes, votes in an
 *   open poll (and adds options when its author allows), uses the buttons
 *   of a bot's message, and replies in the thread of a top-level message.
 *
 * With `botOnlySends` (a direct chat with a bot that only sends messages),
 * nothing new is written: no edit, quote nor reply. The rest stays.
 */
export function messagePermissions(
    message: Message,
    chat: Chat,
    me: {
        /** The chat's bot only sends messages: nobody writes to it. */
        botOnlySends?: boolean;
        id: string;
        /** Chat writes are refused right now (working hours): admins too. */
        outsideWorkHours?: boolean;
        workspaceAdmin: boolean;
        write: boolean;
    },
): IMessagePermissions {
    const deleted = !!message.deleted_at;
    const system = message.kind === 'system';
    const mine = !!message.author && message.author === me.id;
    const chatAdmin =
        chat.membership?.role === 'admin' && !chat.membership.pending;
    const admin = chatAdmin || me.workspaceAdmin;
    const content = message.kind === 'text' || message.kind === 'poll';
    const live = me.write && !deleted && !system;
    const compose = !me.botOnlySends;
    const vote =
        live &&
        message.kind === 'poll' &&
        !!message.poll &&
        !message.poll.closed;
    return {
        act: live,
        addOption:
            vote &&
            !!message.poll?.open_options &&
            message.poll.options.length < POLL_OPTIONS_MAX,
        closePoll:
            me.write &&
            message.kind === 'poll' &&
            !!message.poll &&
            !message.poll.closed &&
            (mine || admin),
        delete:
            content &&
            !deleted &&
            !me.outsideWorkHours &&
            (mine ? me.write : admin),
        edit:
            message.kind === 'text' && !deleted && mine && me.write && compose,
        history:
            !!message.edited_at &&
            (deleted ? me.workspaceAdmin : mine || admin),
        pin: live,
        quote: live && compose,
        // In private chats too: reactions travel inside encrypted messages.
        react: live,
        thread: live && compose && !message.thread_root,
        vote,
    };
}

/**
 * Whether a payload, a message's or an earlier version's, says to dim it:
 * what it asks for is done. Only a bot's message may be: check its author.
 */
export function isDimmed(payload: unknown): boolean {
    return (
        typeof payload === 'object' &&
        payload !== null &&
        'dimmed' in payload &&
        payload.dimmed === true
    );
}

/** Ids of the people a message body mentions (`<@id>`), once each. */
export function mentionedIds(body: string): string[] {
    return [...new Set([...body.matchAll(MENTION_TOKEN)].map((m) => m[1]))];
}

/**
 * Turns the composer's text into a message body: each picked `@label`
 * becomes `<@id>`. Longer labels go first, so "\@Ann Lee" wins over
 * "\@Ann".
 */
export function encodeMentions(text: string, picks: IMentionPick[]): string {
    const sorted = [...picks].sort((a, b) => b.label.length - a.label.length);
    let body = text;
    for (const pick of sorted) {
        const pattern = new RegExp(
            `@${escapeRegExp(pick.label)}(?![\\w])`,
            'g',
        );
        body = body.replace(pattern, `<@${pick.id}>`);
    }
    return body;
}

/**
 * Turns a message body back into the composer's text, for editing:
 * `<@id>` becomes `@label` with the label `labelOf` gives.
 */
export function decodeMentions(
    body: string,
    labelOf: (id: string) => string,
): { picks: IMentionPick[]; text: string } {
    const picks = new Map<string, IMentionPick>();
    const text = body.replace(MENTION_TOKEN, (_, id: string) => {
        const label = labelOf(id);
        picks.set(id, { id, label });
        return `@${label}`;
    });
    return { picks: [...picks.values()], text };
}

/**
 * The mention being typed before the caret: an `@` at the start or after
 * a space, then no space. `null` when the caret isn't in one.
 */
export function mentionQuery(
    text: string,
    caret: number,
): { query: string; start: number } | null {
    const before = text.slice(0, caret);
    const match = /(^|\s)@([^\s@]{0,30})$/.exec(before);
    if (!match) return null;
    return { query: match[2], start: caret - match[2].length - 1 };
}

/**
 * The command being typed: a `/` at the very start of the message, then
 * its name up to the caret (no space yet). `null` otherwise.
 */
export function commandQuery(
    text: string,
    caret: number,
): { query: string; start: number } | null {
    const match = /^\/([a-z]{0,30})$/i.exec(text.slice(0, caret));
    return match ? { query: match[1].toLowerCase(), start: 0 } : null;
}

/**
 * The emoji shortcode being typed before the caret: a `:` at the start or
 * after a space, then at least two letters, digits, `_`, `+` or `-` (so a
 * time like 10:30 doesn't count). `null` when the caret isn't in one.
 */
export function emojiQuery(
    text: string,
    caret: number,
): { query: string; start: number } | null {
    const before = text.slice(0, caret);
    const match = /(^|\s):([a-z0-9_+-]{2,30})$/i.exec(before);
    if (!match) return null;
    return { query: match[2], start: caret - match[2].length - 1 };
}

function escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * The people a message mentions who aren't in its chat: its `<@id>`
 * mentions, once each, without its author nor the chat's `members`.
 */
export function mentionedOutside(
    body: string,
    author: string,
    members: ReadonlySet<string>,
): string[] {
    return mentionedIds(body).filter((id) => id !== author && !members.has(id));
}

/** The longest message preview, in characters. */
const PREVIEW_LENGTH = 140;

/**
 * A message body as plain text, for a notification: mentions as
 * `@name` (the name `nameOf` gives), links as their text, Markdown marks
 * left out, on one line, cut with "…" past `max` characters. Emoji are
 * already characters in a body (custom ones stay `:name:`).
 */
export function messagePreview(
    body: string,
    nameOf: (id: string) => string,
    max = PREVIEW_LENGTH,
): string {
    const text = body
        .replace(MENTION_TOKEN, (_, id: string) => `@${nameOf(id)}`)
        .replace(/```[^\n]*\n?/g, '')
        .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/<((?:https?|mailto):[^>\s]+)>/g, '$1')
        .replace(/^[ \t]{0,3}(?:#{1,6}[ \t]+|>[ \t]?|[-*+][ \t]+)/gm, '')
        .replace(/\*\*|__|~~|`/g, '')
        .replace(/(^|[^\w*])\*(\S(?:[^*]*\S)?)\*(?![\w*])/g, '$1$2')
        .replace(/(^|[^\w])_(\S(?:[^_]*\S)?)_(?!\w)/g, '$1$2')
        .replace(/\s+/g, ' ')
        .trim();
    const chars = Array.from(text);
    if (chars.length <= max) return text;
    return `${chars
        .slice(0, max - 1)
        .join('')
        .trimEnd()}…`;
}
