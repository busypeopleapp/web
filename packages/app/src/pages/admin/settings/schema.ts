import { SettingsSettingOutputTypeEnum } from '@busypeople/server/client/api';

import * as z from 'zod';

const T = SettingsSettingOutputTypeEnum;

/** Bounds of the integer setting types (64-bit ones: JS safe integers). */
const INTEGER_BOUNDS: Readonly<Record<string, [number, number]>> = {
    [T.Int8]: [-128, 127],
    [T.Int16]: [-32768, 32767],
    [T.Int32]: [-2147483648, 2147483647],
    [T.Int64]: [Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER],
    [T.Uint8]: [0, 255],
    [T.Uint16]: [0, 65535],
    [T.Uint32]: [0, 4294967295],
    [T.Uint64]: [0, Number.MAX_SAFE_INTEGER],
};

/** A required string holding a number, checked as a number. */
const numeric = (number: z.ZodNumber) =>
    z.string().trim().min(1).transform(Number).pipe(number);

/**
 * The schema of a setting's value, which is always edited as a string. The
 * messages come from the translated Zod error map.
 *
 * @param type - The setting's type.
 * @returns The schema the edited value must pass before saving.
 */
function settingValueSchema(type: string): z.ZodType<unknown, string> {
    const bounds = INTEGER_BOUNDS[type];
    if (bounds) {
        return numeric(z.number().int().gte(bounds[0]).lte(bounds[1]));
    }
    switch (type) {
        case T.Float32:
        case T.Float64:
            return numeric(z.number());
        case T.Bool:
            return z.enum(['true', 'false']);
        case T.Uuid:
            return z.uuid();
        case T.NullUuid:
            return z.union([z.literal(''), z.uuid()]);
        case T.Duration:
            // Nanoseconds, written by the duration input from a valid text.
            return z.string().regex(/^\d+$/);
        case T.Time:
            return z.string().min(1);
        default:
            return z.string();
    }
}

/** What a setting allows besides its type: bounds, or a list of values. */
export interface ISettingRules {
    /** Highest value, in the form of the value (nanoseconds for a duration). */
    max?: null | string;
    /** Lowest value, likewise. */
    min?: null | string;
    type: string;
    /** The only values allowed. */
    values?: { value: string }[];
}

/** The messages of a value out of its bounds or list, translated. */
export interface IRuleMessages {
    /** Out of `min`…`max` (either may be null: unbounded that side). */
    range: (min: null | string, max: null | string) => string;
    /** Not one of the values allowed. */
    values: () => string;
}

/** Untranslated messages, for tests. */
const PLAIN_MESSAGES: IRuleMessages = {
    range: (min, max) =>
        min !== null && max !== null
            ? `from ${min} to ${max}`
            : min !== null
              ? `at least ${min}`
              : `at most ${max}`,
    values: () => 'one of the values allowed',
};

/** A value compared with a bound: negative below, 0 equal, positive above. */
function compare(type: string, value: string, bound: string): number {
    if (type === T.Duration || INTEGER_BOUNDS[type]) {
        // Exact, even past the safe integers (nanoseconds).
        const a = BigInt(value);
        const b = BigInt(bound);
        return a < b ? -1 : a > b ? 1 : 0;
    }
    return Number(value) - Number(bound);
}

/** The setting types bounds apply to. */
function bounded(type: string): boolean {
    return (
        type === T.Duration ||
        type === T.Float32 ||
        type === T.Float64 ||
        !!INTEGER_BOUNDS[type]
    );
}

/**
 * Validates a setting's edited value: its type first, then its bounds or
 * its list of values, when the server gives them.
 *
 * @returns The message of the first problem, or undefined when valid.
 */
export function settingValueError(
    rules: ISettingRules,
    value: string,
    messages: IRuleMessages = PLAIN_MESSAGES,
): string | undefined {
    const result = settingValueSchema(rules.type).safeParse(value);
    if (!result.success) return result.error.issues[0]?.message;
    if (rules.values?.length) {
        return rules.values.some((v) => v.value === value)
            ? undefined
            : messages.values();
    }
    if (!bounded(rules.type) || value.trim() === '') return undefined;
    const v = value.trim();
    const min = rules.min ?? null;
    const max = rules.max ?? null;
    if (
        (min !== null && compare(rules.type, v, min) < 0) ||
        (max !== null && compare(rules.type, v, max) > 0)
    ) {
        return messages.range(min, max);
    }
    return undefined;
}
