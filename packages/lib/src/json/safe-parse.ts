/**
 * Parses a JSON string, returning `null` instead of throwing on invalid input
 * or empty/missing values. Useful for parsing optional or untrusted JSON
 * payloads at API boundaries.
 *
 * @example
 * ```ts
 * safeJsonParse('{"a":1}')   // { a: 1 }
 * safeJsonParse('')          // null
 * safeJsonParse(null)        // null
 * safeJsonParse('not json')  // null
 * ```
 *
 * @param raw - The JSON string to parse, or `null` / `undefined`.
 * @returns The parsed value, or `null` if input is empty/invalid.
 */
export function safeJsonParse<T = unknown>(
    raw: string | null | undefined,
): T | null {
    if (raw == null || raw === '') return null;
    try {
        return JSON.parse(raw) as T;
    } catch {
        return null;
    }
}
