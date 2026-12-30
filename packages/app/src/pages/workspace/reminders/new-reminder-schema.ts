import {
    characters,
    REMINDER_DESCRIPTION_MAX,
    REMINDER_TITLE_MAX,
} from '@busypeople/lib/reminders/text';
import { isTime } from '@busypeople/lib/time/days';
import type {
    DocumentsPatchReminderInput,
    DocumentsPostReminderInput,
    DocumentsReminderOutput,
} from '@busypeople/server/client/api';
import { zDocumentsPostReminderInput } from '@busypeople/server/zod/zod.gen';

import { DateTime } from 'luxon';
import * as z from 'zod';

/** A text of `max` characters at most, counted as the server does. */
const textUpTo = (max: number) =>
    z
        .string()
        .trim()
        .superRefine((value, ctx) => {
            if (characters(value) <= max) return;
            ctx.addIssue({
                code: 'too_big',
                inclusive: true,
                input: value,
                maximum: max,
                origin: 'string',
            });
        });

/**
 * A reminder set or edited by hand: for the user or another member (`for`),
 * a title (`note`) and maybe a description, a day, maybe a time. One set
 * from a chat (`fromChat`) goes without a title, but for a description.
 */
export const reminderSchema = (fromChat = false) =>
    z
        .object({
            date: z.custom<DateTime>(
                (v) => DateTime.isDateTime(v) && v.isValid,
            ),
            description: textUpTo(REMINDER_DESCRIPTION_MAX),
            for: zDocumentsPostReminderInput.shape.for,
            note: textUpTo(REMINDER_TITLE_MAX),
            /** `HH:MM`, or empty: 9:00. */
            time: z.string().refine((v) => v === '' || isTime(v)),
        })
        .superRefine((values, ctx) => {
            if (values.note || (fromChat && !values.description)) return;
            ctx.addIssue({
                code: 'invalid_type',
                expected: 'string',
                input: undefined,
                path: ['note'],
            });
        });
export type ReminderValues = z.infer<ReturnType<typeof reminderSchema>>;

/** A new reminder's first values: for the user, tomorrow, no time. */
export function newReminderDefaults(now: DateTime): ReminderValues {
    return {
        date: now.plus({ days: 1 }),
        description: '',
        for: null,
        note: '',
        time: '',
    };
}

/**
 * The values of a reminder to edit: its day and time in the user's `zone`,
 * whichever it was set in; no time when it has none.
 */
export function reminderValues(
    reminder: DocumentsReminderOutput,
    zone: string,
): ReminderValues {
    const due = DateTime.fromISO(reminder.due_at).setZone(zone);
    return {
        date: reminder.time ? due : DateTime.fromISO(reminder.date, { zone }),
        description: reminder.description ?? '',
        for: null,
        note: reminder.note ?? '',
        time: reminder.time ? due.toFormat('HH:mm') : '',
    };
}

/**
 * The request setting it. The user's own is in their time zone; another
 * member's time of day is theirs (the zone left out, as /remind does).
 * The description always goes, even empty: without it, the server splits
 * a long note, as for the apps that know none.
 */
export function toReminderInput(
    values: ReminderValues,
    zone: string,
): DocumentsPostReminderInput & { description: string } {
    return {
        date: values.date.toISODate() ?? '',
        description: values.description.trim(),
        for: values.for || undefined,
        note: values.note.trim(),
        time: values.time || undefined,
        zone: values.for ? undefined : zone,
    };
}

/** Whether its day or time was changed. */
export function isMoved(before: ReminderValues, after: ReminderValues) {
    return (
        before.date.toISODate() !== after.date.toISODate() ||
        before.time !== after.time
    );
}

/**
 * The request saving an edited reminder: only what changed, null for
 * nothing. A new day or time goes whole, with the zone it was typed in.
 */
export function toReminderPatch(
    before: ReminderValues,
    after: ReminderValues,
    zone: string,
): DocumentsPatchReminderInput | null {
    const note = after.note.trim();
    const description = after.description.trim();
    const patch: DocumentsPatchReminderInput = {
        ...(note === before.note ? {} : { note }),
        ...(description === before.description ? {} : { description }),
        ...(isMoved(before, after)
            ? { date: after.date.toISODate() ?? '', time: after.time, zone }
            : {}),
    };
    return Object.keys(patch).length ? patch : null;
}

/** Whether it would fire in the past (a time already gone today…). */
export function isPast(
    values: ReminderValues,
    zone: string,
    now: DateTime,
): boolean {
    const at = DateTime.fromISO(
        `${values.date.toISODate()}T${values.time || '09:00'}`,
        { zone },
    );
    return at.isValid && at <= now;
}
