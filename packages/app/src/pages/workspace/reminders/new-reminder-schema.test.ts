import {
    isPast,
    newReminderDefaults,
    reminderSchema,
    reminderValues,
    type ReminderValues,
    toReminderInput,
    toReminderPatch,
} from '@busypeople/app/pages/workspace/reminders/new-reminder-schema';
import type { DocumentsReminderOutput } from '@busypeople/server/client/api';

import { DateTime } from 'luxon';
import { describe, it } from 'vitest';

const zone = 'Europe/Paris';
const now = DateTime.fromISO('2026-12-01T14:00', { zone });

const values = (changes: Partial<ReminderValues> = {}): ReminderValues => ({
    ...newReminderDefaults(now),
    note: 'Call Ann',
    ...changes,
});

const reminder = (changes: Partial<DocumentsReminderOutput> = {}) =>
    ({
        date: '2026-12-02',
        description: 'About the quote',
        due_at: '2026-12-02T08:30:00Z',
        note: 'Call Ann',
        time: '09:30',
        zone,
        ...changes,
    }) as DocumentsReminderOutput;

describe.concurrent(
    '@busypeople/app/pages/workspace/reminders/new-reminder-schema',
    () => {
        it.concurrent(
            'starts for the user, tomorrow, without a time',
            ({ expect }) => {
                const v = newReminderDefaults(now);
                expect([v.for, v.date.toISODate(), v.time, v.note]).toEqual([
                    null,
                    '2026-12-02',
                    '',
                    '',
                ]);
            },
        );

        it.concurrent('asks for a title', ({ expect }) => {
            const ok = (v: ReminderValues, fromChat = false) =>
                reminderSchema(fromChat).safeParse(v).success;
            expect(ok(values({ note: '   ' }))).toBe(false);
            expect(ok(values())).toBe(true);
            // From a chat: only with a description.
            expect(ok(values({ note: '' }), true)).toBe(true);
            expect(ok(values({ description: 'More', note: '' }), true)).toBe(
                false,
            );
        });

        it.concurrent('counts characters as the server does', ({ expect }) => {
            const ok = (v: Partial<ReminderValues>) =>
                reminderSchema().safeParse(values(v)).success;
            expect(ok({ note: '🎉'.repeat(140) })).toBe(true);
            expect(ok({ note: 'x'.repeat(141) })).toBe(false);
            expect(ok({ description: 'x'.repeat(4000) })).toBe(true);
            expect(ok({ description: 'x'.repeat(4001) })).toBe(false);
        });

        it.concurrent('starts an edit in the user’s zone', ({ expect }) => {
            const read = (r: DocumentsReminderOutput) => {
                const v = reminderValues(r, zone);
                return [v.date.toISODate(), v.time, v.note, v.description];
            };
            expect(read(reminder())).toEqual([
                '2026-12-02',
                '09:30',
                'Call Ann',
                'About the quote',
            ]);
            // 23:30 in New York: the next morning in Paris.
            expect(
                read(
                    reminder({
                        description: null,
                        due_at: '2026-12-03T04:30:00Z',
                        note: null,
                        time: '23:30',
                        zone: 'America/New_York',
                    }),
                ),
            ).toEqual(['2026-12-03', '05:30', '', '']);
            expect(read(reminder({ time: null })).slice(0, 2)).toEqual([
                '2026-12-02',
                '',
            ]);
        });

        it.concurrent('saves only what changed', ({ expect }) => {
            const before = reminderValues(reminder(), zone);
            const patch = (changes: Partial<ReminderValues>) =>
                toReminderPatch(before, { ...before, ...changes }, zone);
            expect(patch({})).toBeNull();
            expect(patch({ note: 'Call Bob ' })).toEqual({ note: 'Call Bob' });
            expect(patch({ description: '' })).toEqual({ description: '' });
            // The time taken out: 9:00.
            expect(patch({ time: '' })).toEqual({
                date: '2026-12-02',
                time: '',
                zone,
            });
        });

        it.concurrent(
            'sends the user’s zone, not another member’s',
            ({ expect }) => {
                const mine = toReminderInput(
                    {
                        ...newReminderDefaults(now),
                        note: ' Call Ann ',
                        time: '10:30',
                    },
                    zone,
                );
                expect(mine).toEqual({
                    date: '2026-12-02',
                    // Always there, even empty.
                    description: '',
                    for: undefined,
                    note: 'Call Ann',
                    time: '10:30',
                    zone,
                });
                const theirs = toReminderInput(
                    {
                        ...newReminderDefaults(now),
                        for: '01a21734-fba1-7be6-9900-abf593949207',
                        note: 'Send it',
                    },
                    zone,
                );
                expect([theirs.for, theirs.time, theirs.zone]).toEqual([
                    '01a21734-fba1-7be6-9900-abf593949207',
                    undefined,
                    undefined,
                ]);
            },
        );

        it.concurrent('tells a time already past', ({ expect }) => {
            const today = { ...newReminderDefaults(now), date: now, note: 'x' };
            expect(isPast({ ...today, time: '13:00' }, zone, now)).toBe(true);
            expect(isPast({ ...today, time: '15:00' }, zone, now)).toBe(false);
            // No time: 9:00, gone today.
            expect(isPast(today, zone, now)).toBe(true);
        });
    },
);
