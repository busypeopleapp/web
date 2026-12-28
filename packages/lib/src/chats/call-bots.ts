import type {
    CallsrestCallBotOutput as CallBot,
    CallsrestCallOutput as Call,
} from '@busypeople/server/client/api';

/**
 * An integration's bot in a call, or invited to it: never one of its
 * participants. `state`: `invited` (it hasn't joined yet), `listening` (it
 * is there, even if it hears nobody), `disconnected` (it may come back).
 */
export type ICallBot = CallBot;

/** Why a bot is no longer in a call. */
export type BotLeftReason = 'expired' | 'integration_off' | 'left' | 'removed';

/** A bot that left a call, as the server says it once. */
export interface IBotLeft {
    /** Its `id` in the call's bots. */
    id: string;
    reason: BotLeftReason;
}

const STATES = new Set<string>(['disconnected', 'invited', 'listening']);
const REASONS = new Set<string>([
    'expired',
    'integration_off',
    'left',
    'removed',
]);

/**
 * The bots of a call. None on an older server, which names none; a state
 * not known here reads as `listening`: the safe thing to say.
 */
export function callBots(
    call: null | Partial<Pick<Call, 'bots'>> | undefined,
): ICallBot[] {
    return (call?.bots ?? []).map((bot) =>
        STATES.has(bot.state) ? bot : { ...bot, state: 'listening' },
    );
}

/** Reads why a bot left; a reason not known here reads as `removed`. */
export function readBotLeftReason(value: unknown): BotLeftReason {
    return typeof value === 'string' && REASONS.has(value)
        ? (value as BotLeftReason)
        : 'removed';
}

/** The bot a call's live event says left (`bot_left`), if it does. */
export function readBotLeft(data: unknown): IBotLeft | null {
    const left = (data as { bot_left?: unknown } | null | undefined)
        ?.bot_left as { id?: unknown; reason?: unknown } | null | undefined;
    if (typeof left?.id !== 'string') return null;
    return { id: left.id, reason: readBotLeftReason(left.reason) };
}

/** Tells two states of a call's bots apart: who, and how they are. */
export function callBotsKey(
    call: null | Partial<Pick<Call, 'bots'>> | undefined,
): string {
    return callBots(call)
        .map((b) => `${b.id}:${b.state}`)
        .join(' ');
}

/**
 * A call as an event or the API gives it, with what the user may do with
 * its bot. Only the API's responses say that (events are the same for
 * everyone): an event keeps what was known, while its bot is the same;
 * else nothing is allowed until the API is read again.
 */
export function withBotRights(known: Call | null | undefined, next: Call) {
    if (typeof (next as Partial<Call>).can_invite_bot === 'boolean') {
        return next;
    }
    const ids = (call: Call) =>
        callBots(call)
            .map((b) => b.id)
            .join(' ');
    const same = known?.id === next.id && ids(known) === ids(next);
    return {
        ...next,
        can_invite_bot: same && !!known.can_invite_bot,
        can_remove_bot: same && !!known.can_remove_bot,
    };
}
