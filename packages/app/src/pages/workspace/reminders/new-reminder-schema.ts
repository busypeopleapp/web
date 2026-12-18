import { isTime } from '@busypeople/lib/time/days';
import type { DocumentsPostReminderInput } from '@busypeople/server/client/api';
import { zDocumentsPostReminderInput } from '@busypeople/server/zod/zod.gen';

import { DateTime } from 'luxon';
import * as z from 'zod';

/**
 * A reminder set by hand, without a chat: for the user or another member
 * (`for`), what to remind of (required here), a day, maybe a time.
 */
export const newReminderSchema = z.object({
    date: z.custom<DateTime>((v) => DateTime.isDateTime(v) && v.isValid),
    for: zDocumentsPostReminderInput.shape.for,
    note: z.string().trim().min(1).max(1000),
    /** `HH:MM`, or empty: 9:00. */
    time: z.string().refine((v) => v === '' || isTime(v)),
});
export type NewReminderValues = z.infer<typeof newReminderSchema>;

/** A new reminder's first values: for the user, tomorrow, no time. */
export function newReminderDefaults(now: DateTime): NewReminderValues {
    return { date: now.plus({ days: 1 }), for: null, note: '', time: '' };
}

/**
 * The request setting it. The user's own is in their time zone; another
 * member's time of day is theirs (the zone left out, as /remind does).
 */
export function toReminderInput(
    values: NewReminderValues,
    zone: string,
): DocumentsPostReminderInput {
    return {
        date: values.date.toISODate() ?? '',
        for: values.for || undefined,
        note: values.note.trim(),
        time: values.time || undefined,
        zone: values.for ? undefined : zone,
    };
}

/** Whether it would fire in the past (a time already gone today…). */
export function isPast(
    values: NewReminderValues,
    zone: string,
    now: DateTime,
): boolean {
    const at = DateTime.fromISO(
        `${values.date.toISODate()}T${values.time || '09:00'}`,
        { zone },
    );
    return at.isValid && at <= now;
}
