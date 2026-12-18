/** A piece of a text, matched or not. */
export interface IMatchPart {
    match: boolean;
    text: string;
}

/** A character as compared: lowercase, accents aside. */
function fold(char: string): string {
    return char.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase();
}

/**
 * A text cut where it holds each word of a query, case and accents aside
 * ("ete" finds "Été"): null when one is missing. Every occurrence is
 * marked; an empty query matches, nothing marked.
 */
export function matchWords(text: string, query: string): IMatchPart[] | null {
    return mark(text, fold(query).match(/[\p{L}\p{N}]+/gu) ?? [], true);
}

/**
 * A text cut where it holds any word of a query, case and accents aside:
 * the words it lacks may be in another field (a first name, a last name),
 * as a member search matches them. Words are split on whitespace only, as
 * the server does: `contact@jul` is one word.
 */
export function markWords(text: string, query: string): IMatchPart[] {
    const words = fold(query).split(/\s+/u).filter(Boolean);
    return mark(text, words, false) ?? [{ match: false, text }];
}

/** Marks folded `found` words in `text`; with `all`, null when one lacks. */
function mark(
    text: string,
    found: string[],
    all: boolean,
): IMatchPart[] | null {
    // Longest first: a word inside another doesn't cut its mark.
    const words = [...found].sort((a, b) => b.length - a.length);
    // The folded text, and where each of its characters comes from.
    const chars = Array.from(text);
    let folded = '';
    const from: number[] = [];
    let offset = 0;
    for (const char of chars) {
        const f = fold(char);
        for (let i = 0; i < f.length; i++) from.push(offset);
        folded += f;
        offset += char.length;
    }
    from.push(text.length);

    const marked = new Array<boolean>(text.length).fill(false);
    for (const word of words) {
        let at = folded.indexOf(word);
        if (at < 0 && all) return null;
        while (at >= 0) {
            for (let i = from[at]; i < from[at + word.length]; i++) {
                marked[i] = true;
            }
            at = folded.indexOf(word, at + word.length);
        }
    }

    const parts: IMatchPart[] = [];
    for (let i = 0; i < text.length; i++) {
        const last = parts.at(-1);
        if (last?.match === marked[i]) last.text += text[i];
        else parts.push({ match: marked[i], text: text[i] });
    }
    return parts;
}
