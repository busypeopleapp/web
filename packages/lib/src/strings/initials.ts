/**
 * Initials of a name, for an avatar: the first letter of the first and last
 * words ("Ada Lovelace" → "AL"), or of the only word ("ada" → "A"). For an
 * email, only the part before `@` is used. Empty when there is no letter.
 */
export function initialsOf(name: string): string {
    const base = name.includes('@') ? name.split('@')[0] : name;
    const words = base
        .split(/[\s._-]+/u)
        .map((w) => w.trim())
        .filter(Boolean);
    if (words.length === 0) {
        return '';
    }
    // Array.from keeps letters outside the basic plane (accents, emoji) whole.
    const first = Array.from(words[0])[0] ?? '';
    const last =
        words.length > 1 ? (Array.from(words[words.length - 1])[0] ?? '') : '';
    return (first + last).toLocaleUpperCase();
}

/**
 * A stable number in `[0, count)` for a name, so the same person always gets
 * the same avatar color.
 */
export function colorIndexOf(name: string, count: number): number {
    let hash = 0;
    for (const char of name) {
        hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0;
    }
    return count > 0 ? hash % count : 0;
}
