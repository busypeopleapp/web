/** Longest category or value name. */
export const LABEL_NAME_MAX = 16;
/** Longest short name. */
export const LABEL_SHORT_MAX = 5;

/** The first character of a name: a letter (any language) or a digit. */
const START = /^[\p{L}\p{N}]/u;
/**
 * Any character of a name: letters with their combining marks (Hindi, Thai
 * vowel signs…), digits, `-`, `_` and `.`.
 */
const CHAR = /^[\p{L}\p{M}\p{N}_.-]$/u;

/** Why a name is refused. */
export type LabelNameProblem =
    /** Nothing (once trimmed). */
    | 'empty'
    /** A character other than letters, digits, `-`, `_` and `.`. */
    | 'char'
    /** It starts with `-`, `_`, `.` or a combining mark. */
    | 'start'
    /** Over the length limit. */
    | 'too-long';

/** A name as stored: ends trimmed, Unicode normalized (NFC). */
export function normalizeLabelName(name: string): string {
    return name.trim().normalize('NFC');
}

/** Length in characters (not UTF-16 units), as the server counts. */
export function labelNameLength(name: string): number {
    return [...normalizeLabelName(name)].length;
}

/**
 * What's wrong with a category or value name (or a short name, with
 * `short`), or null when it's valid. The same rules as the server: 1 to 16
 * characters (5 for short names); letters of any language with their
 * combining marks, digits, `-`, `_` and `.`; starting with a letter or
 * digit.
 */
export function labelNameProblem(
    name: string,
    { short = false }: { short?: boolean } = {},
): LabelNameProblem | null {
    const chars = [...normalizeLabelName(name)];
    if (chars.length === 0) return 'empty';
    if (chars.length > (short ? LABEL_SHORT_MAX : LABEL_NAME_MAX)) {
        return 'too-long';
    }
    if (!chars.every((c) => CHAR.test(c))) return 'char';
    if (!START.test(chars[0]!)) return 'start';
    return null;
}

/** Whether a name follows the rules. */
export function isLabelName(name: string): boolean {
    return labelNameProblem(name) === null;
}

/** A name with spaces made `-`: suggested as a space is typed. */
export function suggestLabelName(name: string): string {
    return name.replace(/\s+/g, '-');
}

/** Whether two names are the same (names match case-insensitively). */
export function sameLabelName(a: string, b: string): boolean {
    return (
        normalizeLabelName(a).toLocaleLowerCase() ===
        normalizeLabelName(b).toLocaleLowerCase()
    );
}
