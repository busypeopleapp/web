import {
    isPast,
    newReminderDefaults,
    newReminderSchema,
    toReminderInput,
} from '@busypeople/app/pages/workspace/reminders/new-reminder-schema';

import { DateTime } from 'luxon';
import { describe, it } from 'vitest';

const zone = 'Europe/Paris';
const now = DateTime.fromISO('2026-12-01T14:00', { zone });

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

        it.concurrent('asks for a note', ({ expect }) => {
            const v = { ...newReminderDefaults(now), note: '   ' };
            expect(newReminderSchema.safeParse(v).success).toBe(false);
            expect(
                newReminderSchema.safeParse({ ...v, note: 'Call Ann' }).success,
            ).toBe(true);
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
