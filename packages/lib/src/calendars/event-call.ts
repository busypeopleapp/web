import { type IBotLeft, readBotLeft } from '@busypeople/lib/chats/call-bots';
import type { CalendarsOccurrenceOutput as Occurrence } from '@busypeople/server/client/api';

/** Whose call it is: an event, or one occurrence of a series. */
export interface IEventCallTarget {
    /** The event, or the series. */
    event: string;
    /** For a series: the occurrence's original start. */
    occurrence?: string;
}

/**
 * Where the call of an occurrence shown is: its series' (an occurrence
 * changed on its own too), or the event's.
 */
export function eventCallTarget(
    o: Pick<Occurrence, 'event' | 'recurrence_id' | 'series' | 'start'>,
): IEventCallTarget {
    return o.series
        ? { event: o.series, occurrence: o.recurrence_id ?? o.start }
        : { event: o.event };
}

/** A live change of an event's call: identifiers only. */
export interface IEventCallChange extends IEventCallTarget {
    /** Its bot that just left, and why. */
    botLeft: IBotLeft | null;
    call: string;
    ended: boolean;
}

/** The change a `calendar.event` frame's data tells of, if it's a call's. */
export function readEventCallChange(data: unknown): IEventCallChange | null {
    const frame = data as
        { data?: Partial<IEventCallChange>; type?: unknown } | null | undefined;
    const change = frame?.data;
    if (
        typeof frame?.type !== 'string' ||
        !frame.type.startsWith('event.call_') ||
        typeof change?.event !== 'string' ||
        typeof change.call !== 'string'
    ) {
        return null;
    }
    return {
        botLeft: readBotLeft(change),
        call: change.call,
        ended: frame.type === 'event.call_ended',
        event: change.event,
        occurrence: change.occurrence ?? undefined,
    };
}

/** Whether both are the same call's, however their times are written. */
export function isSameEventCall(
    a: IEventCallTarget,
    b: IEventCallTarget,
): boolean {
    if (a.event !== b.event) return false;
    if (!a.occurrence || !b.occurrence) return !a.occurrence && !b.occurrence;
    return Date.parse(a.occurrence) === Date.parse(b.occurrence);
}

/** The most people invited by email who may join an event's call. */
export const MAX_CALL_GUESTS = 5;

/**
 * Who of the people invited by email joins the call: those chosen, or
 * while nobody was (`null`), everyone if they are few enough, else nobody.
 */
export function callJoiners(
    emails: readonly string[],
    chosen: null | readonly string[],
): string[] {
    if (chosen) return emails.filter((e) => chosen.includes(e));
    return emails.length <= MAX_CALL_GUESTS ? [...emails] : [];
}

/** The choice after letting someone join, or not: then said for everyone. */
export function chooseJoiner(
    emails: readonly string[],
    chosen: null | readonly string[],
    email: string,
    joins: boolean,
): string[] {
    const others = callJoiners(emails, chosen).filter((e) => e !== email);
    return joins && others.length < MAX_CALL_GUESTS
        ? [...others, email]
        : others;
}
