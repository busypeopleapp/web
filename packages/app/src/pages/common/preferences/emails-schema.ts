import { zNotificationsPutEmailPrefsInput } from '@busypeople/server/zod/zod.gen';

import * as z from 'zod';

/** A time of day, `HH:MM`, as the server takes it. */
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * The notification emails' settings: how they're sent, and when.
 * `badTime` is the message for a time not in `HH:MM` form.
 */
export function emailPrefsSchema(badTime: string) {
    return zNotificationsPutEmailPrefsInput.extend({
        daily_time: z.string().regex(TIME, badTime),
    });
}
export type EmailPrefsValues = z.infer<ReturnType<typeof emailPrefsSchema>>;

/** The server's defaults: a daily email at 8:00, else 4 a day. */
export const defaultEmailPrefs: EmailPrefsValues = {
    batched_per_day: 4,
    daily_time: '08:00',
    mode: 'daily',
};

/** The form's values from what the server says (defaults filled in). */
export function emailPrefsValues(prefs: {
    batched_per_day: number;
    daily_time: string;
    mode: string;
}): EmailPrefsValues {
    return {
        batched_per_day: prefs.batched_per_day || 4,
        daily_time: TIME.test(prefs.daily_time) ? prefs.daily_time : '08:00',
        mode:
            prefs.mode === 'batched' || prefs.mode === 'off'
                ? prefs.mode
                : 'daily',
    };
}

/** The values as one string: to tell whether they changed since saved. */
export function emailPrefsKey(values: {
    batched_per_day: null | number | undefined;
    daily_time: string;
    mode: string;
}): string {
    return `${values.mode}|${values.daily_time}|${values.batched_per_day ?? ''}`;
}
