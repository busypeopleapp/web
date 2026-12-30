/** The longest title (`note`) of a reminder, in characters. */
export const REMINDER_TITLE_MAX = 140;

/** The longest description of a reminder, in characters. */
export const REMINDER_DESCRIPTION_MAX = 4000;

/** The longest note of the servers without descriptions, in characters. */
const OLD_NOTE_MAX = 1000;

const ELLIPSIS = '…';

/** A text's length as the server counts it: an emoji is one character. */
export function characters(text: string): number {
    return Array.from(text).length;
}

/**
 * Cuts a text to `max` characters, the "…" counted, between two words:
 * only a first word too long by itself is cut.
 */
export function cutWords(text: string, max: number): string {
    const chars = Array.from(text);
    if (chars.length <= max) return text;
    let end = max - 1;
    for (let at = end; at > 0; at--) {
        if (/\s/.test(chars[at])) {
            end = at;
            break;
        }
    }
    const kept = chars
        .slice(0, end)
        .join('')
        .replace(/[\s.,;:!?-]+$/, '');
    return `${kept}${ELLIPSIS}`;
}

/**
 * A free text (`/remindme …`) as a reminder's title, on one line, and its
 * description: empty when the title says it all, else the whole text.
 */
export function splitReminderText(text: string): {
    description: string;
    note: string;
} {
    const whole = text.trim();
    const line = whole.replace(/\s+/g, ' ');
    if (characters(line) <= REMINDER_TITLE_MAX) {
        return { description: '', note: line };
    }
    return {
        description: cutWords(whole, REMINDER_DESCRIPTION_MAX),
        note: cutWords(line, REMINDER_TITLE_MAX),
    };
}

/**
 * The single note a server without descriptions keeps of both: the
 * description alone when it's the whole text the title was cut from.
 */
export function joinReminderText(note: string, description: string): string {
    const start = note.endsWith(ELLIPSIS) ? note.slice(0, -1) : null;
    const whole =
        start && description.replace(/\s+/g, ' ').startsWith(start)
            ? description
            : [note, description].filter(Boolean).join('\n');
    return cutWords(whole, OLD_NOTE_MAX);
}
