/** A piece of a search excerpt: plain text, a match or not. */
export interface IExcerptPart {
    match: boolean;
    text: string;
}

/** Where a match starts and ends in an excerpt (never HTML). */
const START = '\u0002';
const END = '\u0003';

/**
 * A search excerpt in pieces: the server wraps each match in U+0002 …
 * U+0003, in plain text. Shown as text (matches marked), never as HTML.
 * A stray or unclosed marker counts as an edge. Empty pieces are left out.
 */
export function excerptParts(excerpt: string): IExcerptPart[] {
    const parts: IExcerptPart[] = [];
    let match = false;
    let text = '';
    const flush = () => {
        if (text) parts.push({ match, text });
        text = '';
    };
    for (const char of excerpt) {
        if (char === START || char === END) {
            flush();
            match = char === START;
        } else {
            text += char;
        }
    }
    flush();
    return parts;
}

/** Search starts at this many characters (letters or digits). */
const SEARCH_MIN_LENGTH = 2;

/** Whether a query can be searched: 2 letters or digits at least. */
export function searchable(query: string): boolean {
    return (query.match(/[\p{L}\p{N}]/gu)?.length ?? 0) >= SEARCH_MIN_LENGTH;
}

/**
 * A text (a page's name) with what a search matched marked, as the server
 * matches: words starting with a word looked for, case aside (accents
 * count). The start of each such word is marked.
 */
export function highlightWords(text: string, query: string): IExcerptPart[] {
    const words = (query.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
        // The longest first: "test" before "te".
        .sort((a, b) => b.length - a.length);
    const parts: IExcerptPart[] = [];
    const push = (match: boolean, piece: string) => {
        if (!piece) return;
        const last = parts.at(-1);
        if (last?.match === match) last.text += piece;
        else parts.push({ match, text: piece });
    };
    let at = 0;
    for (const found of text.matchAll(/[\p{L}\p{N}]+/gu)) {
        const word = found[0];
        const start = found.index;
        const lower = word.toLocaleLowerCase();
        const prefix = words.find((w) => lower.startsWith(w));
        if (!prefix) continue;
        push(false, text.slice(at, start));
        push(true, word.slice(0, prefix.length));
        at = start + prefix.length;
    }
    push(false, text.slice(at));
    return parts;
}
