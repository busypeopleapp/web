/**
 * Generic helpers to parse and serialize URL search-param values.
 *
 * The functions accept the raw `string | null` returned by
 * `URLSearchParams.get` (or `null` when missing) and return JS-friendly types.
 * Serializers return `undefined` when the value is the "default" and therefore
 * should be omitted from the URL — caller can pass the result through:
 *
 * ```ts
 * const out = new URLSearchParams();
 * const v = serializeUrlList(['a', 'b']);
 * if (v !== undefined) out.set('key', v);
 * ```
 */

// ---------------------------------------------------------------------------
// Parsers
// ---------------------------------------------------------------------------

const TRUTHY_FLAG_VALUES = new Set(['1', 'true', 'yes']);
const FALSY_FLAG_VALUES = new Set(['0', 'false', 'no']);

/**
 * Boolean flag, case-insensitive. `true` when the value is `"1"`, `"true"`,
 * or `"yes"` (any letter casing). Otherwise (including `null` or unknown
 * tokens) `false`. Use for "off by default, on when present" toggles like
 * `?archived=1`.
 */
export function parseUrlFlag(value: string | null): boolean {
    if (!value) return false;
    return TRUTHY_FLAG_VALUES.has(value.toLowerCase());
}

/**
 * Tri-state boolean, case-insensitive.
 *
 * - `"1"`, `"true"`, `"yes"` → `true`
 * - `"0"`, `"false"`, `"no"` → `false`
 * - anything else (including `null`) → `undefined`
 *
 * Use for filters that have an explicit "no preference" state separate from
 * on/off.
 */
export function parseUrlTriBool(value: string | null): boolean | undefined {
    if (!value) return undefined;
    const lower = value.toLowerCase();
    if (TRUTHY_FLAG_VALUES.has(lower)) return true;
    if (FALSY_FLAG_VALUES.has(lower)) return false;
    return undefined;
}

/**
 * Parse a comma-separated list of values. Returns an empty array when the
 * value is `null` or empty. Empty segments (e.g. trailing commas) are dropped.
 */
export function parseUrlList(value: string | null): string[] {
    if (!value) return [];
    return value.split(',').filter((s) => s.length > 0);
}

/**
 * Parse a value as one of `allowed`. Returns `fallback` when the value is
 * `null`, empty, or not in the allowed list.
 */
export function parseUrlEnum<T extends string>(
    value: string | null,
    allowed: readonly T[],
    fallback: T,
): T {
    if (!value) return fallback;
    return (allowed as readonly string[]).includes(value)
        ? (value as T)
        : fallback;
}

/**
 * Parse a comma-separated list, keeping only entries that appear in `allowed`.
 * Order is preserved as encoded; duplicates are removed (first occurrence wins).
 */
export function parseUrlEnumList<T extends string>(
    value: string | null,
    allowed: readonly T[],
): T[] {
    if (!value) return [];
    const valid = new Set<string>(allowed);
    const seen = new Set<T>();
    const out: T[] = [];
    for (const raw of value.split(',')) {
        if (valid.has(raw) && !seen.has(raw as T)) {
            out.push(raw as T);
            seen.add(raw as T);
        }
    }
    return out;
}

/**
 * Parse an ordered key list against a known full set. Unknown / duplicate
 * entries are dropped, then any keys from `defaultOrder` not present in the
 * URL are appended (in their default order). The result always contains every
 * key in `defaultOrder` exactly once — useful for column-order persistence
 * where hidden keys still need a slot.
 */
export function parseUrlOrderedKeys<T extends string>(
    value: string | null,
    defaultOrder: readonly T[],
): T[] {
    const valid = new Set<string>(defaultOrder);
    const seen = new Set<T>();
    const out: T[] = [];
    if (value) {
        for (const raw of value.split(',')) {
            if (valid.has(raw) && !seen.has(raw as T)) {
                out.push(raw as T);
                seen.add(raw as T);
            }
        }
    }
    for (const k of defaultOrder) {
        if (!seen.has(k)) out.push(k);
    }
    return out;
}

// ---------------------------------------------------------------------------
// Serializers
// ---------------------------------------------------------------------------

/** Returns `"1"` when on, `undefined` otherwise (so callers can `.set` only when set). */
export function serializeUrlFlag(value: boolean): string | undefined {
    return value ? '1' : undefined;
}

/** Returns `"true"` / `"false"` / `undefined` (when no preference). */
export function serializeUrlTriBool(
    value: boolean | undefined,
): string | undefined {
    if (value === true) return 'true';
    if (value === false) return 'false';
    return undefined;
}

/** Joins with comma; returns `undefined` for an empty list. */
export function serializeUrlList(value: readonly string[]): string | undefined {
    return value.length === 0 ? undefined : value.join(',');
}

/**
 * Joins an ordered key list with comma — but returns `undefined` when the
 * order matches `defaultOrder` exactly (so the URL stays clean when nothing
 * has been reordered).
 */
export function serializeUrlOrderedKeys<T extends string>(
    value: readonly T[],
    defaultOrder: readonly T[],
): string | undefined {
    if (
        value.length === defaultOrder.length &&
        value.every((k, i) => k === defaultOrder[i])
    ) {
        return undefined;
    }
    return value.join(',');
}
