/** What separates the decimals and the thousands in a locale. */
function separators(locale: string): { decimal: string; group: string } {
    const parts = new Intl.NumberFormat(locale, {
        useGrouping: true,
    }).formatToParts(1_234_567.8);
    const of = (type: string) => parts.find((p) => p.type === type)?.value;
    return { decimal: of('decimal') ?? '.', group: of('group') ?? '' };
}

/**
 * Reads a number as a person writes it in their language (`1 234,5` in
 * French, `1,234.5` in English). A dot is always taken for the decimals
 * where it doesn't separate the thousands.
 *
 * @param text - What was typed.
 * @param locale - The BCP 47 tag of the language (`fr-FR`).
 * @returns The number, or null when it isn't one.
 */
export function parseNumber(text: string, locale: string): null | number {
    const { decimal, group } = separators(locale);
    let plain = text.replace(/[\s'’]/g, '').replace('−', '-');
    if (group.trim()) plain = plain.replaceAll(group, '');
    plain = plain.replace(decimal, '.');
    return /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(plain) ? Number(plain) : null;
}

/** A number as a person writes it in their language, to be edited. */
export function writeNumber(value: number, locale: string): string {
    return new Intl.NumberFormat(locale, {
        maximumFractionDigits: 20,
        useGrouping: false,
    }).format(value);
}
