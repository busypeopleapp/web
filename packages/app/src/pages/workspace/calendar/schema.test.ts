import {
    answerOf,
    answerTarget,
    calendarSchema,
    changesInvited,
    changesTimesOrRule,
    eventFormValues,
    eventSchema,
    eventTimes,
    shiftSeries,
    toCalendarInput,
    toEventInput,
    withCall,
    withDraft,
} from '@busypeople/app/pages/workspace/calendar/schema';
import type {
    CalendarsEventOutput,
    CalendarsPatchEventInput,
} from '@busypeople/server/client/api';

import { DateTime } from 'luxon';
import { describe, it } from 'vitest';

const zone = 'Europe/Paris';

describe.concurrent('@busypeople/app/pages/workspace/calendar/schema', () => {
    it.concurrent('invites the guests a link asks for', ({ expect }) => {
        const v = eventFormValues(
            {
                allDay: false,
                calendar: 'c1',
                end: DateTime.fromISO('2026-11-27T15:00', { zone }),
                guests: ['u2'],
                start: DateTime.fromISO('2026-11-27T14:30', { zone }),
            },
            zone,
        );
        expect([v.attendees, v.startTime, v.endTime]).toEqual([
            ['u2'],
            '14:30',
            '15:00',
        ]);
    });

    it.concurrent('starts a new event where it was asked', ({ expect }) => {
        const v = eventFormValues(
            {
                allDay: false,
                calendar: 'c1',
                start: DateTime.fromISO('2026-11-27T14:30', { zone }),
            },
            zone,
        );
        expect([v.startDate, v.startTime, v.endTime, v.busy]).toEqual([
            '2026-11-27',
            '14:30',
            '15:30',
            true,
        ]);
        const day = eventFormValues(
            {
                allDay: true,
                calendar: 'c1',
                start: DateTime.fromISO('2026-11-27', { zone }),
            },
            zone,
        );
        expect([day.endDate, day.busy]).toEqual(['2026-11-27', false]);
        // Days selected: to the last one (the end is the day after it).
        const days = eventFormValues(
            {
                allDay: true,
                calendar: 'c1',
                end: DateTime.fromISO('2026-11-30', { zone }),
                start: DateTime.fromISO('2026-11-27', { zone }),
            },
            zone,
        );
        expect([days.startDate, days.endDate]).toEqual([
            '2026-11-27',
            '2026-11-29',
        ]);
        // A range selected: its end.
        const range = eventFormValues(
            {
                allDay: false,
                calendar: 'c1',
                end: DateTime.fromISO('2026-11-27T16:15', { zone }),
                start: DateTime.fromISO('2026-11-27T14:30', { zone }),
            },
            zone,
        );
        expect([range.startTime, range.endDate, range.endTime]).toEqual([
            '14:30',
            '2026-11-27',
            '16:15',
        ]);
    });

    it.concurrent('sends timed events in the time zone', ({ expect }) => {
        const v = eventFormValues(
            {
                allDay: false,
                calendar: 'c1',
                start: DateTime.fromISO('2026-11-27T09:00', { zone }),
            },
            zone,
        );
        const input = toEventInput({ ...v, title: '  Stand-up ' }, zone);
        expect(input).toMatchObject({
            end: '2026-11-27T10:00:00+01:00',
            start: '2026-11-27T09:00:00+01:00',
            time_zone: zone,
            title: 'Stand-up',
        });
    });

    it.concurrent(
        'sends all-day events by days, the end the day after the last',
        ({ expect }) => {
            const days = (startDate: string, endDate: string) =>
                eventTimes(
                    {
                        allDay: true,
                        endDate,
                        endTime: '00:00',
                        startDate,
                        startTime: '00:00',
                    },
                    zone,
                );
            expect(days('2026-11-27', '2026-11-27')).toEqual({
                end: '2026-11-28T00:00:00Z',
                start: '2026-11-27T00:00:00Z',
            });
            expect(days('2026-11-27', '2026-11-29')).toEqual({
                end: '2026-11-30T00:00:00Z',
                start: '2026-11-27T00:00:00Z',
            });
            // An end before the start, as left from timed values: one day.
            expect(days('2026-11-27', '2026-11-20').end).toBe(
                '2026-11-28T00:00:00Z',
            );
        },
    );

    it.concurrent('reads an event back, all-day by date', ({ expect }) => {
        const v = eventFormValues(
            {
                calendar: 'c1',
                event: {
                    all_day: true,
                    busy: false,
                    calendar: 'c1',
                    call_enabled: false,
                    created_at: '',
                    created_via_app: null,
                    description: '',
                    end: '2026-11-30T00:00:00Z',
                    id: 'e1',
                    location: '',
                    masked: false,
                    private: false,
                    revision: 1,
                    start: '2026-11-27T00:00:00Z',
                    status: 'confirmed',
                    time_zone: zone,
                    title: 'Offsite',
                    uid: 'u',
                    updated_at: '',
                    updated_via_app: null,
                },
            },
            zone,
        );
        // Its days (to the 29th: it ends on the 30th); 9:00 to 10:00
        // should it become timed.
        expect([v.startDate, v.startTime, v.endDate, v.endTime]).toEqual([
            '2026-11-27',
            '09:00',
            '2026-11-29',
            '10:00',
        ]);
        // All day: its last day not before its first.
        const schema = eventSchema({ endBeforeStart: 'before' });
        expect(schema.safeParse({ ...v, calendar: 'c1' }).success).toBe(true);
        expect(
            schema.safeParse({ ...v, calendar: 'c1', endDate: '2026-11-01' })
                .error?.issues[0]?.path,
        ).toEqual(['endDate']);
        expect(
            schema.safeParse({
                ...v,
                allDay: false,
                endDate: v.startDate,
                endTime: '08:00',
            }).error?.issues[0]?.message,
        ).toBe('before');
    });

    it.concurrent('wants a title and an end after the start', ({ expect }) => {
        const v = eventFormValues(
            {
                allDay: false,
                calendar: 'c1',
                start: DateTime.fromISO('2026-11-27T09:00', { zone }),
            },
            zone,
        );
        expect(eventSchema().safeParse(v).success).toBe(false);
        expect(eventSchema().safeParse({ ...v, title: 'A' }).success).toBe(
            true,
        );
        const before = eventSchema().safeParse({
            ...v,
            endTime: '08:00',
            title: 'A',
        });
        expect(before.success).toBe(false);
        expect(before.error?.issues[0].path).toEqual(['endTime']);
    });

    it.concurrent('tells a change of times or rule', ({ expect }) => {
        const v = eventFormValues(
            {
                allDay: false,
                calendar: 'c1',
                start: DateTime.fromISO('2026-11-27T09:00', { zone }),
            },
            zone,
        );
        expect(changesTimesOrRule(v, { ...v, title: 'Other' })).toBe(false);
        expect(changesTimesOrRule(v, { ...v, startTime: '09:30' })).toBe(true);
        expect(changesTimesOrRule(v, { ...v, recurrence: 'FREQ=DAILY' })).toBe(
            true,
        );
    });

    it.concurrent(
        'builds calendars, shared ones with their options',
        ({ expect }) => {
            const values = {
                color: '#2563eb',
                description: ' 12 seats, 2nd floor ',
                membersCanEdit: true,
                name: ' Room A ',
                noOverlap: true,
                visibility: 'public' as const,
            };
            expect(calendarSchema().safeParse(values).success).toBe(true);
            expect(
                calendarSchema().safeParse({ ...values, color: 'blue' })
                    .success,
            ).toBe(false);
            expect(toCalendarInput(values, true)).toEqual({
                color: '#2563eb',
                description: '12 seats, 2nd floor',
                members_can_edit: true,
                name: 'Room A',
                no_overlap: true,
                shared: true,
                visibility: 'public',
            });
            // Only a default calendar may be left unnamed.
            expect(
                calendarSchema().safeParse({ ...values, name: '  ' }).success,
            ).toBe(false);
            expect(
                calendarSchema(true).safeParse({ ...values, name: '  ' })
                    .success,
            ).toBe(true);
            expect(toCalendarInput(values, false)).toEqual({
                color: '#2563eb',
                description: '12 seats, 2nd floor',
                name: 'Room A',
                visibility: 'public',
            });
        },
    );

    it.concurrent('moves a series as its occurrence moved', ({ expect }) => {
        // The 3rd occurrence moved an hour later, and made 30 min longer.
        expect(
            shiftSeries(
                { end: '2026-11-02T10:00:00Z', start: '2026-11-02T09:00:00Z' },
                '2026-11-16T09:00:00Z',
                { end: '2026-11-16T11:30:00Z', start: '2026-11-16T10:00:00Z' },
            ),
        ).toEqual({
            end: '2026-11-02T11:30:00Z',
            start: '2026-11-02T10:00:00Z',
        });
    });
    it.concurrent('sends an answer where it belongs', ({ expect }) => {
        // A single event.
        expect(answerTarget({ event: 'e' }, 'one')).toEqual({ event: 'e' });
        // An occurrence of a series: alone, or the whole series.
        const plain = {
            event: 's',
            recurrence_id: '2026-12-01T09:00:00Z',
            series: 's',
        };
        expect(answerTarget(plain, 'one')).toEqual({
            event: 's',
            occurrence: '2026-12-01T09:00:00Z',
        });
        expect(answerTarget(plain, 'all')).toEqual({ event: 's' });
        // An occurrence changed on its own: its own id.
        const changed = { ...plain, event: 'o' };
        expect(answerTarget(changed, 'one')).toEqual({ event: 'o' });
        expect(answerTarget(changed, 'all')).toEqual({ event: 's' });
    });

    it.concurrent('tells who is invited changed', ({ expect }) => {
        const v = eventFormValues(
            { allDay: false, calendar: 'c', start: DateTime.now() },
            zone,
        );
        for (const which of ['attendees', 'external'] as const) {
            const changes = (a: string[], b: string[]) =>
                changesInvited(
                    which,
                    { ...v, [which]: a },
                    { ...v, [which]: b },
                );
            expect(changes(['a', 'b'], ['b', 'a'])).toBe(false);
            expect(changes(['a'], [])).toBe(true);
        }
    });

    it.concurrent('gives a call, never all day', ({ expect }) => {
        const v = {
            ...eventFormValues(
                { allDay: false, calendar: 'c', start: DateTime.now() },
                zone,
            ),
            call: true,
        };
        const day = { ...v, allDay: true };
        expect(toEventInput(v, zone).call_enabled).toBe(true);
        expect(toEventInput(day, zone).call_enabled).toBe(false);

        const said = (
            before: typeof v,
            after: typeof v,
            input: CalendarsPatchEventInput = toEventInput(after, zone),
            one = false,
        ) => withCall(input, before, after, one).call_enabled;
        expect(said(v, { ...v, title: 'Other' })).toBeUndefined();
        expect(said({ ...v, call: false }, v)).toBe(true);
        expect(said(v, { ...v, call: false })).toBe(false);
        // All day: off in the same save, even when it was already.
        expect(said(v, day)).toBe(false);
        expect(said(day, day)).toBe(false);
        // All day still, its times left to the series: nothing to say.
        expect(said(day, day, { call_enabled: false })).toBeUndefined();
        // One of a series: never.
        expect(said({ ...v, call: false }, v, undefined, true)).toBe(undefined);
    });

    it.concurrent('invites people by email', ({ expect }) => {
        const v = {
            ...eventFormValues(
                { allDay: false, calendar: 'c', start: DateTime.now() },
                zone,
            ),
            title: 'Review',
        };
        // Nobody: the field is left out.
        expect(toEventInput(v, zone)).not.toHaveProperty('external_attendees');
        // Typed but not added: with the others, each once.
        const typed = withDraft({
            ...v,
            external: ['ana@a.example'],
            externalDraft: 'Bo@b.example, ana@a.example',
        });
        expect(typed.externalDraft).toBe('');
        expect(toEventInput(typed, zone).external_attendees).toEqual([
            { email: 'ana@a.example' },
            { email: 'bo@b.example' },
        ]);
    });

    it.concurrent('says who joins the call once chosen', ({ expect }) => {
        const v = {
            ...eventFormValues(
                { allDay: false, calendar: 'c', start: DateTime.now() },
                zone,
            ),
            external: ['a@a.example', 'b@b.example'],
        };
        const chosen = { ...v, joiners: ['b@b.example', 'gone@a.example'] };
        expect(toEventInput(chosen, zone).external_attendees).toEqual([
            { can_join_call: false, email: 'a@a.example' },
            { can_join_call: true, email: 'b@b.example' },
        ]);
        expect(changesInvited('external', v, chosen)).toBe(true);
        expect(changesInvited('external', chosen, { ...chosen })).toBe(false);

        const read = (...choices: (boolean | null)[]) =>
            eventFormValues(
                {
                    calendar: 'c',
                    event: {
                        all_day: false,
                        end: '2026-12-17T10:00:00Z',
                        external_attendees: choices.map((can_join_call, i) => ({
                            can_join_call,
                            email: `${i}@a.example`,
                        })),
                        start: '2026-12-17T09:00:00Z',
                    } as unknown as CalendarsEventOutput,
                },
                zone,
            ).joiners;
        expect(read()).toBeNull();
        expect(read(null, null)).toBeNull();
        expect(read(null, true, false)).toEqual(['1@a.example']);
        expect(read(false)).toEqual([]);
    });

    it.concurrent('checks the addresses, and how many', ({ expect }) => {
        const v = {
            ...eventFormValues(
                { allDay: false, calendar: 'c', start: DateTime.now() },
                zone,
            ),
            endDate: '2999-01-01',
            title: 'Review',
        };
        const issues = (values: Partial<typeof v>) =>
            eventSchema()
                .safeParse({ ...v, ...values })
                .error?.issues.map((i) => [i.path.join('.'), i.message]) ?? [];
        expect(issues({ externalDraft: 'ana@a.example' })).toEqual([]);
        expect(issues({ externalDraft: 'ana@a.example nope' })).toEqual([
            ['externalDraft', 'invalid-email nope'],
        ]);
        // Members and external people together.
        const attendees = Array.from({ length: 99 }, (_, i) => `u${i}`);
        const external = ['ana@a.example'];
        expect(issues({ attendees, external })).toEqual([]);
        expect(
            issues({ attendees, external, externalDraft: 'bo@b.example' }),
        ).toEqual([['attendees', 'more-than 100']]);
        // A bot is nobody: it doesn't count.
        const checked = eventSchema({}, (id) => id === 'bot').safeParse({
            ...v,
            attendees: [...attendees, 'bot'],
            external,
        });
        expect(checked.success).toBe(true);
    });

    it.concurrent('reads an answer, an occurrence one first', ({ expect }) => {
        const event = {
            attendees: [
                { answer: 'accepted' as const, comment: 'ok', user: 'ann' },
            ],
            occurrence_answers: [
                {
                    answer: 'declined' as const,
                    occurrence: '2026-12-01T09:00:00Z',
                    user: 'ann',
                },
            ],
        } as unknown as Parameters<typeof answerOf>[0];
        expect(answerOf(event, 'ann')).toMatchObject({
            answer: 'accepted',
            comment: 'ok',
        });
        expect(answerOf(event, 'ann', '2026-12-01T09:00:00Z')).toMatchObject({
            answer: 'declined',
        });
        expect(answerOf(event, 'ann', '2026-12-08T09:00:00Z')?.answer).toBe(
            'accepted',
        );
        expect(answerOf(event, 'bob')).toBeNull();
    });
});
