import { withBotRights } from '@busypeople/lib/chats/call-bots';
import type { CallsrestCallOutput as Call } from '@busypeople/server/client/api';

/**
 * Why a call ended (`end_reason`, and a call message's `state` once over):
 * - `''`: nobody was left in it;
 * - `initiator`: who started it ended it for everyone;
 * - `admin`: a chat or workspace admin ended it for everyone;
 * - `quota`: the workspace used up its monthly call hours;
 * - `missed`: nobody answered;
 * - `declined`: declined (a direct chat);
 * - `expired`: it went on too long (12 hours).
 */
export type CallEndReason =
    '' | 'admin' | 'declined' | 'expired' | 'initiator' | 'missed' | 'quota';

const END_REASONS = new Set<string>([
    '',
    'admin',
    'declined',
    'expired',
    'initiator',
    'missed',
    'quota',
]);

/** A call's end reason as the server says it; unknown ones read as `''`. */
export function readEndReason(value: unknown): CallEndReason {
    // `ended`: an older server's word for nobody left.
    return typeof value === 'string' && END_REASONS.has(value)
        ? (value as CallEndReason)
        : '';
}

/** How a call message's call went (its payload, kept up to date). */
export interface ICallPayload {
    /** The bots that took part, apart from `people` (their members' ids). */
    bots?: string[];
    call: string;
    /** Its length, once over. */
    duration_s?: number;
    /** Who ended it (the last to leave, who started it, an admin). */
    ended_by?: string;
    /** How many people from outside the workspace took part, once over. */
    guests?: number;
    kind: 'audio' | 'video';
    /** The members who took part, once over. */
    people?: string[];
    started_by?: string;
    /** Going on, or why it ended. */
    state: 'ongoing' | CallEndReason;
}

/** A call message's payload, or `null` if it isn't one. */
export function callPayload(payload: unknown): ICallPayload | null {
    const p = payload as
        | (Omit<Partial<ICallPayload>, 'state'> & { state?: unknown })
        | null
        | undefined;
    if (!p || typeof p.call !== 'string' || typeof p.state !== 'string') {
        return null;
    }
    return {
        ...p,
        call: p.call,
        kind: p.kind === 'video' ? 'video' : 'audio',
        state: p.state === 'ongoing' ? 'ongoing' : readEndReason(p.state),
    };
}

/** A call's length as said: "45 s", "12 min", "1 h 05". */
export function formatCallDuration(seconds: number): string {
    if (seconds < 60) return `${Math.max(0, Math.round(seconds))} s`;
    const minutes = Math.round(seconds / 60);
    if (minutes < 60) return `${minutes} min`;
    return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`;
}

/** The devices still in a call. */
function activeParticipants(call: Call): Call['participants'] {
    return call.participants.filter((p) => !p.left_at);
}

/** The people in a call now, once each. */
export function callPeople(call: Call): string[] {
    return [...new Set(activeParticipants(call).map((p) => p.user))];
}

/**
 * The names of the people from outside the workspace in a call, by their
 * id in it, those who left too: no member has these ids.
 */
export function callGuests(
    call: Pick<Call, 'participants'>,
): ReadonlyMap<string, string> {
    return new Map(
        call.participants
            .filter((p) => p.external)
            .map((p) => [p.user, p.name ?? '']),
    );
}

/** The names of everyone in a call a guest reads, by their id in it. */
export function callNames(
    call: Pick<Call, 'participants'>,
): ReadonlyMap<string, string> {
    return new Map(call.participants.map((p) => [p.user, p.name ?? '']));
}

/**
 * Whether a call should ring here: a ringing call (a direct chat's or a
 * group's) still going, started by someone else, that the user hasn't
 * joined (from any device).
 */
export function shouldRing(call: Call, me: string): boolean {
    return (
        call.ring &&
        !call.ended_at &&
        call.started_by !== me &&
        !callPeople(call).includes(me)
    );
}

/**
 * The calls going on, by chat, after a `call.*` event of a chat: started
 * and updated ones kept, ended ones dropped.
 */
export function applyCallEvent(
    calls: ReadonlyMap<string, Call>,
    chatId: string,
    event: { data?: unknown; type: string },
): ReadonlyMap<string, Call> {
    switch (event.type) {
        case 'call.started':
        case 'call.updated': {
            const call = event.data as Call;
            if (call.ended_at) return without(calls, chatId);
            return new Map(calls).set(
                chatId,
                withBotRights(calls.get(chatId), call),
            );
        }
        case 'call.ended':
            return without(calls, chatId);
        default:
            return calls;
    }
}

function without(
    calls: ReadonlyMap<string, Call>,
    chatId: string,
): ReadonlyMap<string, Call> {
    if (!calls.has(chatId)) return calls;
    const next = new Map(calls);
    next.delete(chatId);
    return next;
}
