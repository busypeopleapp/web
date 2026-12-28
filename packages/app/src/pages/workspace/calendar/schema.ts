import { callJoiners } from '@busypeople/lib/calendars/event-call';
import { splitEmails } from '@busypeople/lib/guests/emails';
import type {
    CalendarsEventOutput as CalendarEvent,
    CalendarsPatchEventInput,
    CalendarsPostCalendarInput,
    CalendarsPostEventInput,
} from '@busypeople/server/client/api';
import {
    zCalendarsPostCalendarInput,
    zCalendarsPostEventInput,
    zCalendarsPutAnswerInput,
} from '@busypeople/server/zod/zod.gen';

import { DateTime } from 'luxon';
import * as z from 'zod';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;

/** The most people invited to an event, members and external ones. */
const MAX_ATTENDEES = 100;

const address = z.email();

/** What the event form says of its own rules, translated by the caller. */
interface IEventMessages {
    /** The end isn't after the start. */
    endBeforeStart: string;
    /** This isn't an email address. */
    invalidEmail: (text: string) => string;
    /** More people than `max`. */
    tooMany: (max: number) => string;
}

/**
 * The event form: its dates and times apart (as the inputs give them), in
 * the user's time zone.
 */
export const eventSchema = (
    {
        endBeforeStart = 'end-before-start',
        invalidEmail = (text) => `invalid-email ${text}`,
        tooMany = (max) => `more-than ${max}`,
    }: Partial<IEventMessages> = {},
    /** Whether an attendee is a bot: not one of the people counted. */
    isBot: (user: string) => boolean = () => false,
) =>
    z
        .object({
            allDay: z.boolean(),
            /** Members invited: ids. */
            attendees: z.array(z.string()),
            busy: z.boolean(),
            calendar: z.string().min(1),
            /** It has a call (kept while all day, which has none). */
            call: z.boolean(),
            description: zCalendarsPostEventInput.shape.description.unwrap(),
            endDate: z.string().regex(DATE),
            endTime: z.string().regex(TIME),
            /** People invited by email, from outside the workspace. */
            external: z.array(z.string()),
            /** Addresses typed, not in `external` yet: saved with them. */
            externalDraft: z.string().superRefine((text, ctx) => {
                const bad = splitEmails(text).filter(
                    (e) => !address.safeParse(e).success,
                );
                if (bad.length) {
                    ctx.addIssue({
                        code: 'custom',
                        message: bad.map(invalidEmail).join(' '),
                    });
                }
            }),
            /** Of `external`, who joins the call; `null`: nobody chosen. */
            joiners: z.array(z.string()).nullable(),
            location: zCalendarsPostEventInput.shape.location.unwrap(),
            private: z.boolean(),
            recurrence: z.string().max(1000),
            startDate: z.string().regex(DATE),
            startTime: z.string().regex(TIME),
            status: z.enum(['cancelled', 'confirmed', 'tentative']),
            title: zCalendarsPostEventInput.shape.title.trim().min(1),
        })
        .superRefine((v, ctx) => {
            if (
                v.attendees.filter((id) => !isBot(id)).length +
                    withDraft(v).external.length >
                MAX_ATTENDEES
            ) {
                ctx.addIssue({
                    code: 'custom',
                    message: tooMany(MAX_ATTENDEES),
                    path: ['attendees'],
                });
            }
            // All day: its last day, not before its first.
            if (v.allDay) {
                if (v.endDate < v.startDate) {
                    ctx.addIssue({
                        code: 'custom',
                        message: endBeforeStart,
                        path: ['endDate'],
                    });
                }
                return;
            }
            if (
                `${v.endDate}T${v.endTime}` <= `${v.startDate}T${v.startTime}`
            ) {
                ctx.addIssue({
                    code: 'custom',
                    message: endBeforeStart,
                    path: ['endTime'],
                });
            }
        });
export type IEventFormValues = z.infer<ReturnType<typeof eventSchema>>;

/** The addresses typed put with those of the list, each once. */
export function withDraft<
    T extends Pick<IEventFormValues, 'external' | 'externalDraft'>,
>(values: T): T {
    return {
        ...values,
        external: [
            ...new Set([
                ...values.external,
                ...splitEmails(values.externalDraft),
            ]),
        ],
        externalDraft: '',
    };
}

/**
 * Who is invited by email, as the API takes it: the full list. Who joins
 * the call is said for everyone once chosen, and for nobody until then.
 */
export function externalInput({
    external,
    joiners,
}: Pick<IEventFormValues, 'external' | 'joiners'>): NonNullable<
    CalendarsPostEventInput['external_attendees']
> {
    if (!joiners) return external.map((email) => ({ email }));
    const joining = callJoiners(external, joiners);
    return external.map((email) => ({
        can_join_call: joining.includes(email),
        email,
    }));
}

/** Who was chosen to join an event's call; `null` while nobody was. */
function readJoiners(event: CalendarEvent): IEventFormValues['joiners'] {
    const external = event.external_attendees ?? [];
    // `== null`: an older server says nothing of it.
    if (external.every((a) => a.can_join_call == null)) return null;
    return external.filter((a) => a.can_join_call).map((a) => a.email);
}

/** Whether the event gets a call: not while it lasts all day. */
export function hasCall(
    values: Pick<IEventFormValues, 'allDay' | 'call'>,
): boolean {
    return values.call && !values.allDay;
}

/**
 * Keeps in a change (`input`) whether the event has a call only when it
 * must be said: changed, or made to last all day. Never for one occurrence
 * of a series (`one`): the call is the whole series'.
 */
export function withCall(
    input: CalendarsPatchEventInput,
    before: IEventFormValues | null,
    after: IEventFormValues,
    one = false,
): CalendarsPatchEventInput {
    const said =
        !one &&
        (!!input.all_day || !before || hasCall(before) !== hasCall(after));
    if (!said) delete input.call_enabled;
    return input;
}

/** An event's start and end as the API takes them. */
export function eventTimes(
    values: Pick<
        IEventFormValues,
        'allDay' | 'endDate' | 'endTime' | 'startDate' | 'startTime'
    >,
    zone: string,
): { end: string; start: string } {
    if (values.allDay) {
        // Its days, at midnight UTC; the end, the day after the last.
        const day = (date: string) =>
            DateTime.fromISO(date, { zone: 'utc' }).startOf('day');
        const first = day(values.startDate);
        const last = DateTime.max(first, day(values.endDate));
        return {
            end: last.plus({ days: 1 }).toISO({ suppressMilliseconds: true })!,
            start: first.toISO({ suppressMilliseconds: true })!,
        };
    }
    const at = (date: string, time: string) =>
        DateTime.fromISO(`${date}T${time}`, { zone }).toISO({
            suppressMilliseconds: true,
        })!;
    return {
        end: at(values.endDate, values.endTime),
        start: at(values.startDate, values.startTime),
    };
}

/** The request creating (or wholly changing) an event. */
export function toEventInput(
    values: IEventFormValues,
    zone: string,
): CalendarsPostEventInput {
    return {
        all_day: values.allDay,
        attendees: values.attendees,
        busy: values.busy,
        call_enabled: hasCall(values),
        description: values.description,
        ...(values.external.length
            ? { external_attendees: externalInput(values) }
            : {}),
        location: values.location,
        private: values.private,
        recurrence: values.recurrence,
        status: values.status,
        time_zone: zone,
        title: values.title.trim(),
        ...eventTimes(values, zone),
    };
}

/**
 * The form's values: an event's (its occurrence's start and end when
 * given), or a new one's from where it was asked (an hour long; all day:
 * that day, free).
 */
export function eventFormValues(
    from:
        | {
              calendar: string;
              event: CalendarEvent;
              occurrence?: { end: string; start: string };
          }
        | {
              allDay: boolean;
              calendar: string;
              /** A range selected: its end (else an hour long). */
              end?: DateTime;
              /** Members invited from the start. */
              guests?: string[];
              start: DateTime;
          },
    zone: string,
): IEventFormValues {
    if ('event' in from) {
        const { event } = from;
        const start = from.occurrence?.start ?? event.start;
        const end = from.occurrence?.end ?? event.end;
        const read = (iso: string) =>
            event.all_day
                ? DateTime.fromISO(iso, { zone: 'utc' })
                : DateTime.fromISO(iso).setZone(zone);
        const s = read(start);
        // All day: its last day (the end is the day after), and an hour
        // from 9:00 should it become timed.
        const e = event.all_day ? s.set({ hour: 10 }) : read(end);
        const last = event.all_day
            ? DateTime.max(s, read(end).minus({ days: 1 }))
            : e;
        return {
            allDay: event.all_day,
            attendees: (event.attendees ?? []).map((a) => a.user),
            busy: event.busy,
            calendar: from.calendar,
            call: event.call_enabled,
            description: event.description,
            endDate: last.toISODate()!,
            endTime: e.toFormat('HH:mm'),
            external: (event.external_attendees ?? []).map((a) => a.email),
            externalDraft: '',
            joiners: readJoiners(event),
            location: event.location,
            private: event.private,
            recurrence: event.recurrence ?? '',
            startDate: s.toISODate()!,
            startTime: event.all_day ? '09:00' : s.toFormat('HH:mm'),
            status: event.status,
            title: event.title,
        };
    }
    const start = from.start.setZone(zone);
    const end = from.end?.setZone(zone) ?? start.plus({ hours: 1 });
    return {
        allDay: from.allDay,
        attendees: from.guests ?? [],
        busy: !from.allDay,
        calendar: from.calendar,
        call: false,
        description: '',
        // All day: the last day (a range selected ends the day after it).
        endDate: (from.allDay
            ? from.end
                ? DateTime.max(start, end.minus({ days: 1 }))
                : start
            : end
        ).toISODate()!,
        endTime: end.toFormat('HH:mm'),
        external: [],
        externalDraft: '',
        joiners: null,
        location: '',
        private: false,
        recurrence: '',
        startDate: start.toISODate()!,
        startTime: start.toFormat('HH:mm'),
        status: 'confirmed',
        title: '',
    };
}

/**
 * Whether who is invited changed, in any order: the members
 * (`attendees`), or the people invited by email (`external`) and who of
 * them joins the call.
 */
export function changesInvited(
    which: 'attendees' | 'external',
    before: IEventFormValues,
    after: IEventFormValues,
): boolean {
    const listed = (values: IEventFormValues) =>
        (which === 'attendees'
            ? [...values.attendees]
            : externalInput(values).map(
                  (a) => `${a.email} ${String(a.can_join_call)}`,
              )
        )
            .sort()
            .join(',');
    return listed(before) !== listed(after);
}

/**
 * Whether a change moves the event's times or its repeat rule: applied to
 * all of a series, that discards its occurrences changed one by one.
 */
export function changesTimesOrRule(
    before: IEventFormValues,
    after: IEventFormValues,
): boolean {
    return (
        before.allDay !== after.allDay ||
        before.startDate !== after.startDate ||
        (!after.allDay &&
            (before.endDate !== after.endDate ||
                before.startTime !== after.startTime ||
                before.endTime !== after.endTime)) ||
        before.recurrence !== after.recurrence
    );
}

/**
 * The calendar form: a name, a description, a colour, who sees it, a shared
 * one's options.
 * `unnamed`: a default calendar, whose name may be left empty (it then
 * shows its owner's name).
 */
export function calendarSchema(unnamed = false) {
    const name = zCalendarsPostCalendarInput.shape.name.trim();
    return z.object({
        color: z.union([z.literal(''), z.string().regex(/^#[0-9a-fA-F]{6}$/)]),
        description: zCalendarsPostCalendarInput.shape.description
            .unwrap()
            .trim(),
        membersCanEdit: z.boolean(),
        name: unnamed ? name : name.min(1),
        noOverlap: z.boolean(),
        visibility: z.enum(['private', 'public']),
    });
}
export type ICalendarFormValues = z.infer<ReturnType<typeof calendarSchema>>;

/** The request creating a calendar; `shared`: a workspace calendar. */
export function toCalendarInput(
    values: ICalendarFormValues,
    shared: boolean,
): CalendarsPostCalendarInput {
    return {
        color: values.color,
        // Empty: none (and in a change, cleared).
        description: values.description.trim(),
        name: values.name.trim(),
        visibility: values.visibility,
        ...(shared
            ? {
                  members_can_edit: values.membersCanEdit,
                  no_overlap: values.noOverlap,
                  shared: true,
              }
            : {}),
    };
}

/**
 * A series' new start and end when one of its occurrences is changed for
 * "All events": the series moves by as much as that occurrence did.
 */
export function shiftSeries(
    series: { end: string; start: string },
    occurrenceStart: string,
    next: { end: string; start: string },
): { end: string; start: string } {
    const moved = DateTime.fromISO(next.start).diff(
        DateTime.fromISO(occurrenceStart),
    );
    const length = DateTime.fromISO(next.end).diff(
        DateTime.fromISO(next.start),
    );
    const start = DateTime.fromISO(series.start).setZone('utc').plus(moved);
    return {
        end: start.plus(length).toISO({ suppressMilliseconds: true })!,
        start: start.toISO({ suppressMilliseconds: true })!,
    };
}

/** The custom repeat form. */
export const repeatSchema = z
    .object({
        count: z.number().int().min(1).max(1000).nullable(),
        end: z.enum(['count', 'never', 'until']),
        freq: z.enum(['DAILY', 'MONTHLY', 'WEEKLY', 'YEARLY']),
        interval: z.number().int().min(1).max(999).nullable(),
        monthly: z.enum(['date', 'weekday']),
        until: z.string(),
        weekdays: z.array(z.enum(['FR', 'MO', 'SA', 'SU', 'TH', 'TU', 'WE'])),
    })
    .superRefine((v, ctx) => {
        if (v.interval === null) {
            ctx.addIssue({
                code: 'invalid_type',
                expected: 'number',
                input: undefined,
                path: ['interval'],
            });
        }
        if (v.end === 'count' && v.count === null) {
            ctx.addIssue({
                code: 'invalid_type',
                expected: 'number',
                input: undefined,
                path: ['count'],
            });
        }
        if (v.end === 'until' && !DATE.test(v.until)) {
            ctx.addIssue({
                code: 'invalid_type',
                expected: 'string',
                input: undefined,
                path: ['until'],
            });
        }
    });
export type IRepeatFormValues = z.infer<typeof repeatSchema>;

/**
 * The answer form: a comment, and for an occurrence of a series whether
 * the answer is for it alone or for all the events.
 */
export const answerSchema = z.object({
    comment: zCalendarsPutAnswerInput.shape.comment.unwrap(),
    scope: z.enum(['all', 'one']),
});
export type IAnswerFormValues = z.infer<typeof answerSchema>;

/**
 * Where an answer goes: the event answered, and the occurrence (its
 * original start) when only that one of a series is. An occurrence changed
 * on its own has its own id: answered alone without naming it.
 */
export function answerTarget(
    occurrence: {
        event: string;
        recurrence_id?: null | string;
        series?: null | string;
    },
    scope: IAnswerFormValues['scope'],
): { event: string; occurrence?: string } {
    const series = occurrence.series;
    if (!series) return { event: occurrence.event };
    if (scope === 'all') return { event: series };
    if (occurrence.event !== series) return { event: occurrence.event };
    return {
        event: series,
        occurrence: occurrence.recurrence_id ?? undefined,
    };
}

/** An answer to an invitation, as the API gives it. */
export type Answer = 'accepted' | 'declined' | 'needs_action' | 'tentative';

/**
 * Someone's answer to an event: theirs to the occurrence `occurrence`
 * (its original start) when they gave one, else to the whole event.
 */
export function answerOf(
    event: CalendarEvent | null,
    user: string | undefined,
    occurrence?: null | string,
): { answer: Answer; comment?: string; hidden?: boolean } | null {
    const attendee = event?.attendees?.find((a) => a.user === user);
    if (!attendee) return null;
    const one = occurrence
        ? event?.occurrence_answers?.find(
              (a) => a.user === user && a.occurrence === occurrence,
          )
        : undefined;
    return one
        ? { answer: one.answer, comment: one.comment }
        : {
              answer: attendee.answer,
              comment: attendee.comment,
              hidden: attendee.hidden,
          };
}
