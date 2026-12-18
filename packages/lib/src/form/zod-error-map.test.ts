import type { IZodErrorMapGettext } from '@busypeople/lib/form/zod-error-map';
import { createZodErrorMap } from '@busypeople/lib/form/zod-error-map';

import { vsprintf } from 'sprintf-js';
import { describe, it } from 'vitest';
import * as z from 'zod';

// Untranslated gettext: the message itself, singular or plural.
const errorMap = createZodErrorMap({
    _: (msgID: string, ...vars: unknown[]) => vsprintf(msgID, vars),
    GetN: (msgID: string, msgIDPlural: string, n: number, ...vars: unknown[]) =>
        vsprintf(n === 1 ? msgID : msgIDPlural, vars),
} as IZodErrorMapGettext);

const message = (schema: z.ZodType, input: unknown): string | undefined =>
    schema.safeParse(input, { error: errorMap }).error?.issues[0]?.message;

describe.concurrent('@busypeople/lib/form/zod-error-map', () => {
    it.concurrent.for<[string, z.ZodType, unknown, string]>([
        ['missing value', z.string(), undefined, 'This field is required.'],
        [
            'empty required string',
            z.string().min(1),
            '',
            'This field is required.',
        ],
        [
            'short string',
            z.string().min(3),
            'ab',
            'Must be at least 3 characters.',
        ],
        [
            'long string',
            z.string().max(1),
            'ab',
            'Must be at most 1 character.',
        ],
        [
            'exact length',
            z.string().length(4),
            'ab',
            'Must be exactly 4 characters.',
        ],
        ['not a number', z.number(), 'x', 'Enter a number.'],
        ['not an integer', z.int(), 'x', 'Enter a number.'],
        [
            'number too small',
            z.number().gte(0),
            -1,
            'Must be greater than or equal to 0.',
        ],
        ['number too big', z.number().lt(10), 10, 'Must be less than 10.'],
        [
            'too few items',
            z.array(z.string()).min(2),
            ['a'],
            'Select at least 2 items.',
        ],
        ['email', z.email(), 'nope', 'Enter a valid email address.'],
        ['url', z.url(), 'nope', 'Enter a valid URL.'],
        ['datetime', z.iso.datetime(), 'nope', 'Enter a valid date.'],
        ['uuid', z.uuid(), 'nope', 'This value has an invalid format.'],
        [
            'enum',
            z.enum(['a', 'b']),
            'c',
            'Select one of the available options.',
        ],
        [
            'multiple of',
            z.number().multipleOf(5),
            3,
            'Must be a multiple of 5.',
        ],
        [
            'refine without message',
            z.string().refine(() => false),
            'x',
            'This value is not valid.',
        ],
    ])('%s', ([, schema, input, expected], { expect }) => {
        expect(message(schema, input)).toBe(expected);
    });

    it.concurrent('keeps a message written in the schema', ({ expect }) => {
        expect(message(z.string().min(3, 'Too short!'), 'a')).toBe(
            'Too short!',
        );
    });
});
