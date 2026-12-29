import { displayName } from '@busypeople/lib/members/names';
import type { WorkspacesWorkspaceMemberOutput } from '@busypeople/server/client/api';

/**
 * The name fields of a member, of a workspace or of a project, or as a
 * reference resolves them (no email).
 */
type Member = Partial<
    Pick<
        WorkspacesWorkspaceMemberOutput,
        | 'email'
        | 'first_name'
        | 'last_name'
        | 'middle_name'
        | 'nickname'
        | 'title'
    >
> & { bot?: null | { handle: string } };

/**
 * Name shown for a workspace member: nickname, else the civility, first,
 * middle and last names, else email (empty without one), else, for a bot,
 * its `@handle`.
 */
function memberLabel(m: Member): string {
    return (
        displayName(m) || m.email || (m.bot?.handle ? `@${m.bot.handle}` : '')
    );
}

/** An integration's bot, rather than a person. */
function isBot(m: {
    bot?: unknown;
    kind?: string;
}): m is { bot: NonNullable<WorkspacesWorkspaceMemberOutput['bot']> } {
    return m.kind === 'bot' && !!m.bot;
}

/**
 * A bot that can be asked something: mentioned, it answers. Left out of
 * the mention suggestions otherwise.
 */
function isMentionable(m: { bot?: unknown; kind?: string }): boolean {
    return !isBot(m) || m.bot.mentionable;
}

/**
 * A bot that only sends messages: in a direct chat with it, people read
 * and react, nothing more. Never on a server that doesn't say so. Said of
 * a removed one too: its chat, open again before it is read again, must not
 * offer to write.
 */
function botOnlySends(m: { bot?: unknown; kind?: string }): boolean {
    return isBot(m) && !!m.bot.direct_chats_read_only;
}

/**
 * A bot someone can talk to in a direct chat: it takes messages and
 * listens to them.
 */
function canMessageBot(m: { bot?: unknown; kind?: string }): boolean {
    return (
        isBot(m) &&
        !m.bot.removed &&
        m.bot.mentionable &&
        m.bot.can_message &&
        !botOnlySends(m)
    );
}

export { botOnlySends, canMessageBot, isBot, isMentionable, memberLabel };
