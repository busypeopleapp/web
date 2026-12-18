/**
 * Orders occurrences by when they start. The server gives a single event in
 * UTC and a recurring one in its own time zone ("08:45Z", "09:30+01:00"):
 * compared as times, never as text.
 */
export function compareStarts(
    a: { start: string },
    b: { start: string },
): number {
    return Date.parse(a.start) - Date.parse(b.start);
}
