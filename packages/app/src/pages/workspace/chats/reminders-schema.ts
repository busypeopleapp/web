import { isTime } from '@busypeople/lib/time/days';

import { DateTime } from 'luxon';
import * as z from 'zod';

/** A day and time picked for a message's reminder. */
export const customReminderSchema = z.object({
    date: z.custom<DateTime>((v) => DateTime.isDateTime(v) && v.isValid),
    time: z.string().refine(isTime),
});
export type CustomReminderValues = z.infer<typeof customReminderSchema>;

/**
 * A quick choice's day and time from `now` (in the user's zone): in some
 * minutes, or (null) tomorrow at 9:00.
 */
export function reminderIn(
    now: DateTime,
    minutes: null | number,
): { date: string; time: string } {
    const at =
        minutes === null
            ? now.plus({ days: 1 }).set({ hour: 9, minute: 0 })
            : now.plus({ minutes });
    return {
        date: at.toISODate() ?? '',
        time: at.toFormat('HH:mm'),
    };
}
