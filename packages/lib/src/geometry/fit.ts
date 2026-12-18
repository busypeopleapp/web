/**
 * How many marks fit after a text, taken in order (the first matters
 * most): the text keeps its whole width first, then each mark (and the
 * gap before it) while there's room. One that doesn't fit leaves out
 * those after it too, so a lesser mark never shows without a greater one.
 */
export function fitAfter(
    available: number,
    textWidth: number,
    markWidths: readonly number[],
    gap: number,
): number {
    let used = textWidth;
    let count = 0;
    for (const width of markWidths) {
        used += gap + width;
        if (used > available) break;
        count += 1;
    }
    return count;
}
