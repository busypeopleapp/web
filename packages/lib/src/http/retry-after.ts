/**
 * How long to wait before trying again, in seconds, as a refused request
 * says it (`Retry-After`, on a `429 RateLimit`): a number of seconds, or
 * an HTTP date. `null` when the answer doesn't say.
 *
 * @param error - The request's error.
 * @param now - The current time, in ms (for an HTTP date).
 */
export function getRetryAfter(
    error: unknown,
    now: number = Date.now(),
): null | number {
    const headers = (
        error as null | { response?: { headers?: Record<string, unknown> } }
    )?.response?.headers;
    const value = headers?.['retry-after'];
    if (typeof value !== 'string' || value.trim() === '') return null;
    const text = value.trim();
    if (/^\d+$/.test(text)) return Math.max(1, Number(text));
    const at = Date.parse(text);
    if (Number.isNaN(at)) return null;
    return Math.max(1, Math.ceil((at - now) / 1000));
}
