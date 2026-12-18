/**
 * Title returns a copy of the string s with all letters that begin words uppercased.
 *
 * @param str - String to title case.
 */
export function title(str: string): string {
    return Array.from(str.matchAll(/(\s*)(\S)(\S*)(\s*)/gmu)).reduce<string>(
        (acc, match) => {
            return (
                acc +
                match[1] +
                (match[2] || '').toUpperCase() +
                match[3] +
                match[4]
            );
        },
        '',
    );
}

/**
 * Capitalizes the first letter of a string.
 *
 * @param str - String to capitalize.
 */
export function capitalize(str: string): string {
    return str.charAt(0).toUpperCase() + str.slice(1);
}

/**
 * Replaces all newlines in the string to '\\n'.
 *
 * @param str - String to normalize newlines.
 */
export function normalizeNewLines(str: string): string {
    return str.replace('\r\n', '\n').replace('\v', '\n');
}

/**
 * Limits the length of a string to a specified limit.
 * If the string is longer than the limit, it appends '…' to the end.
 *
 * @param str    - String to limit.
 * @param limit  - Maximum length of the string.
 */
export function limitText(str: string, limit: number): string {
    if (str.length > limit) {
        return str.substring(0, limit - 1) + '…';
    }
    return str;
}

/**
 * Generates a random string of specified length.
 *
 * @param length    - Length of the random string.
 * @param alphabet  - Alphabet to use for generating the random string.
 */
export function random(
    length = 15,
    alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789',
): string {
    let result = '';
    const charactersLength = alphabet.length;
    let counter = 0;
    while (counter < length) {
        result += alphabet.charAt(Math.floor(Math.random() * charactersLength));
        counter += 1;
    }
    return result;
}

/**
 * Counts the number of lines in a string.
 *
 * @param val  - String to count lines on.
 */
export function countLines(val: string): number {
    return normalizeNewLines(val).split(/\n/g).length;
}
