import { DateTime } from '@busypeople/lib/time/types';

const DAY = 24 * 3600;

const pad = (n: number) => String(n).padStart(2, '0');

/** Whether a language writes its hours with AM and PM. */
export function hasMeridiem(luxonCode: string): boolean {
    return !!new Intl.DateTimeFormat(luxonCode, {
        hour: 'numeric',
    }).resolvedOptions().hour12;
}

/**
 * A time of day (`HH:mm`, or `HH:mm:ss`) as a language writes it, like the
 * times shown elsewhere: `18:15` in French, `6:15 PM` in American English.
 * Empty when it is not a time.
 */
export function formatClock(
    time: string,
    luxonCode: string,
    seconds = false,
): string {
    const date = DateTime.fromISO(`2000-01-01T${time}`);
    if (!time || !date.isValid) return '';
    return (
        date
            .setLocale(luxonCode)
            .toLocaleString(
                seconds ? DateTime.TIME_WITH_SECONDS : DateTime.TIME_SIMPLE,
            )
            // Some languages put a narrow no-break space before AM and PM.
            .replace(/\s/g, ' ')
    );
}

/**
 * Reads a time typed by a person, in either notation whatever the language:
 * `18:15`, `18h15`, `1815`, `18`, `6:15 PM`, `6pm`. Without AM or PM, it is
 * read on 24 hours.
 *
 * @returns `HH:mm` (`HH:mm:ss` with `seconds`), or null when it is no time.
 */
export function parseClock(text: string, seconds = false): null | string {
    const match =
        /^(?:(\d{1,2})(?:\s*[:h.]\s*(?:(\d{1,2})(?:\s*[:m.]\s*(\d{1,2})\s*s?)?)?)?|(\d{1,2})(\d{2}))\s*(?:([ap])\.?\s?m?\.?)?$/i.exec(
            text.trim(),
        );
    if (!match) return null;
    let hour = Number(match[1] ?? match[4]);
    const minute = Number(match[2] ?? match[5] ?? 0);
    const second = Number(match[3] ?? 0);
    const meridiem = match[6]?.toLowerCase();
    if (meridiem) {
        // "18:15 PM" is clear enough; "18:15 AM" and "0:15 PM" are not.
        if (meridiem === 'a' ? hour > 12 : hour === 0) return null;
        if (hour <= 12) hour = (hour % 12) + (meridiem === 'p' ? 12 : 0);
    }
    if (hour > 23 || minute > 59 || second > 59) return null;
    return [hour, minute, ...(seconds ? [second] : [])].map(pad).join(':');
}

/** Whether a text being typed already has its hours and its minutes. */
export function isWholeClock(text: string): boolean {
    return /^\s*(?:\d{1,2}\s*[:h.]\s*\d{2}|\d{3,4})/i.test(text);
}

/** Moves a time of day by some seconds, around midnight. */
export function shiftClock(time: string, by: number, seconds = false): string {
    const [h = 0, m = 0, s = 0] = time.split(':').map(Number);
    const total = (((h * 3600 + m * 60 + s + by) % DAY) + DAY) % DAY;
    return [
        Math.floor(total / 3600),
        Math.floor(total / 60) % 60,
        ...(seconds ? [total % 60] : []),
    ]
        .map(pad)
        .join(':');
}
