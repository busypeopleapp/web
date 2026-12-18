/**
 * The language a mail link asks for (`?locale=fr_FR`), when the app has
 * it: exactly one of `supported`; anything else is ignored (null), the
 * usual detection then.
 */
export function linkLocale(
    value: null | string | undefined,
    supported: readonly { code: string }[],
): null | string {
    const code = value?.trim();
    if (!code) return null;
    return supported.some((l) => l.code === code) ? code : null;
}
