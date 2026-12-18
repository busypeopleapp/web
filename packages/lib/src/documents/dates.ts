import { isTime } from '@busypeople/lib/time/days';

/**
 * Dates mentioned in documents (`dateMention`): a day, maybe a time in an
 * IANA zone, and whether to be reminded. A to-do linked to a task takes
 * its first date as the task's due date.
 */

/** What a date chip holds. */
export interface IDateMention {
    date: string;
    remind?: boolean;
    time?: null | string;
    zone?: null | string;
}

/**
 * The attributes of a date chip as the server takes them: a time only
 * with its zone, `remind` only when set.
 */
export function dateMentionAttributes(mention: IDateMention): {
    date: string;
    remind: boolean | null;
    time: null | string;
    zone: null | string;
} {
    const time = isTime(mention.time) ? mention.time : null;
    return {
        date: mention.date,
        remind: mention.remind ? true : null,
        time,
        zone: time ? (mention.zone ?? null) : null,
    };
}
