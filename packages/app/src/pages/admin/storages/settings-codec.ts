import { safeJsonParse } from '@busypeople/lib/json/safe-parse';

/**
 * Settings on the wire are JSON strings. The OpenAPI generator still types
 * the `*Input.settings` request fields as `Array<number>`, so we cast at this
 * boundary; the actual JSON serialization happens here.
 */

export function encodeSettings(obj: unknown): number[] {
    return JSON.stringify(obj) as unknown as number[];
}

export function decodeSettings<T = Record<string, unknown>>(
    raw: string | null | undefined,
): T | null {
    return safeJsonParse<T>(raw);
}
