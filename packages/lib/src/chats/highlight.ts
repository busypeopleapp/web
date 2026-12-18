/** A piece of a text: matching a search, or not. */
export interface ITextPart {
    match: boolean;
    text: string;
}

// Lower case, without accents, one character for one: positions in the
// folded text are positions in the original.
function foldChar(char: string): string {
    const folded = char
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .toLowerCase();
    return folded.length === 1 ? folded : char.toLowerCase().charAt(0) || char;
}

/**
 * Splits a text around the words a search matches, as the chat search
 * does: each word of the query is the start of a word of the text, case
 * and accents aside ("réu plan" in "Réunion de planning").
 */
export function highlightTerms(text: string, query: string): ITextPart[] {
    const terms = query
        .split(/\s+/)
        .map((t) => [...t].map(foldChar).join(''))
        .filter(Boolean);
    if (terms.length === 0 || !text)
        return text ? [{ match: false, text }] : [];
    const chars = [...text];
    const folded = chars.map(foldChar);
    const marked = new Array<boolean>(chars.length).fill(false);
    for (let i = 0; i < chars.length; i++) {
        // Only at the start of a word.
        if (i > 0 && /[\p{L}\p{N}]/u.test(chars[i - 1])) continue;
        for (const term of terms) {
            const length = [...term].length;
            if (folded.slice(i, i + length).join('') === term) {
                for (let j = i; j < i + length; j++) marked[j] = true;
            }
        }
    }
    const parts: ITextPart[] = [];
    chars.forEach((char, i) => {
        const last = parts.at(-1);
        if (last && last.match === marked[i]) {
            last.text += char;
        } else {
            parts.push({ match: marked[i], text: char });
        }
    });
    return parts;
}
