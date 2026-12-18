import { DateTime } from 'luxon';

/** The words for the moments too close for a number (translated). */
export interface IRelativeWords {
    /** About a minute ago. */
    aMinuteAgo: string;
    /** A few seconds ago (10 to 45). */
    fewSecondsAgo: string;
    /** In about a minute. */
    inAMinute: string;
    /** In a few seconds (10 to 45). */
    inFewSeconds: string;
    /** Within 10 seconds either way. */
    justNow: string;
}

/**
 * How long ago (or until) a moment, in words: "just now" within 10
 * seconds, "a few seconds ago", "a minute ago", then the language's own
 * ("13 minutes ago", "in 2 hours", "3 days ago"). Never "0 seconds ago".
 * Empty for a date that can't be read.
 */
export function relativeTime(
    at: DateTime | string,
    {
        locale,
        now = Date.now(),
        words,
    }: { locale: string; now?: number; words: IRelativeWords },
): string {
    const when = typeof at === 'string' ? DateTime.fromISO(at) : at;
    if (!when.isValid) return '';
    const seconds = (now - when.toMillis()) / 1000;
    const away = Math.abs(seconds);
    if (away < 10) return words.justNow;
    const past = seconds > 0;
    if (away < 45) return past ? words.fewSecondsAgo : words.inFewSeconds;
    if (away < 90) return past ? words.aMinuteAgo : words.inAMinute;
    return (
        when.setLocale(locale).toRelative({ base: DateTime.fromMillis(now) }) ??
        ''
    );
}
