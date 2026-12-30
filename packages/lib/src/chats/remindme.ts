import { REMIND_ME_COMMAND as COMMAND } from '@busypeople/lib/chats/remindme-command';

import * as chrono from 'chrono-node';
import { DateTime } from 'luxon';

/**
 * The `/remindme` command of the message box, as in Slack:
 * "/remindme [me] <what> <when>", in French or English ("in 20 minutes",
 * "tomorrow at 9am", "lundi 14h", "le 24 décembre"). Read here, never sent
 * as a message.
 */

/** A reminder read from the command. */
export interface IRemindMe {
    /** The day, `YYYY-MM-DD`, in the user's zone. */
    date: string;
    /** What to be reminded of; empty for none. */
    note: string;
    /**
     * Said from now ("in 20 minutes"): a moment, not a time of day, so it
     * keeps the user's zone for someone else too.
     */
    relative: boolean;
    /** The time `HH:MM`, or null: reminded at 9:00 (the server's). */
    time: null | string;
    /** When it fires, in the user's zone. */
    when: DateTime;
    zone: string;
}

/** Why the command can't make a reminder. */
export type RemindMeError = 'no-date' | 'past';

/** Words left around the note once the date is taken out. */
const LEADING = /^(?:me|moi)\s+|^(?:to|de|d’|d')\s*/i;
const TRAILING =
    /\s+(?:le|la|les|à|a|au|aux|at|on|in|dans|pour|for|by|vers|avant|before|the)$/i;

/**
 * The note: the text without its date, nor the words joining them. Its
 * line breaks stay: a long one becomes the reminder's description.
 */
function cleanNote(text: string): string {
    let note = text
        .replace(/[^\S\n]+/g, ' ')
        .replace(/ ?\n ?/g, '\n')
        .trim();
    for (let changed = true; changed;) {
        const next = note.replace(LEADING, '').replace(TRAILING, '').trim();
        changed = next !== note;
        note = next;
    }
    return note;
}

/** Two digits. */
const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Reads the command at `now` in the user's `zone`: the reminder, or why
 * there's none (no date found, or a time already past). Without a time,
 * the reminder fires at 9:00 that day.
 */
export function parseRemindMe(
    text: string,
    now: Date,
    zone: string,
): { error: RemindMeError } | { reminder: IRemindMe } {
    return parseReminder(text.trimStart().replace(COMMAND, ''), now, zone);
}

/**
 * Reads "<what> <when>" (a command's body) at `now` in `zone`, as
 * {@link parseRemindMe} does.
 */
export function parseReminder(
    text: string,
    now: Date,
    zone: string,
): { error: RemindMeError } | { reminder: IRemindMe } {
    const body = text.trim();
    const local = DateTime.fromJSDate(now).setZone(zone);
    const reference = { instant: now, timezone: local.offset };
    const options = { forwardDate: true };
    // The date that ends latest in the text: the "<when>" at its end.
    const found = [
        ...chrono.fr.parse(body, reference, options),
        ...chrono.en.parse(body, reference, options),
    ].sort(
        (a, b) =>
            b.index + b.text.length - (a.index + a.text.length) ||
            b.text.length - a.text.length,
    )[0];
    if (!found) return { error: 'no-date' };

    const start = found.start;
    const year = start.get('year') ?? local.year;
    const month = start.get('month') ?? local.month;
    const day = start.get('day') ?? local.day;
    const timed = start.isCertain('hour');
    const hour = timed ? (start.get('hour') ?? 9) : 9;
    const minute = timed ? (start.get('minute') ?? 0) : 0;
    const when = DateTime.fromObject(
        { day, hour, minute, month, year },
        { zone },
    );
    if (!when.isValid || when <= local) return { error: 'past' };

    const note = cleanNote(
        body.slice(0, found.index) +
            ' ' +
            body.slice(found.index + found.text.length),
    );
    return {
        reminder: {
            date: `${year}-${pad(month)}-${pad(day)}`,
            note,
            relative: /^(?:in|dans|d’ici|d'ici)\s/i.test(found.text.trim()),
            time: timed ? `${pad(hour)}:${pad(minute)}` : null,
            when,
            zone,
        },
    };
}
