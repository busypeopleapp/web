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

/**
 * Validates a setting's edited value.
 *
 * @returns The message of the first problem, or undefined when valid.
 */
export function settingValueError(
    type: string,
    value: string,
): string | undefined {
    const result = settingValueSchema(type).safeParse(value);
    return result.success ? undefined : result.error.issues[0]?.message;
}
