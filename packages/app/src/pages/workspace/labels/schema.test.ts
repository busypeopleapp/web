import {
    categoryFormValues,
    categorySchema,
    takenNames,
    toCategoryPatchInput,
    toCategoryPostInput,
    toValuePatchInput,
    toValuePostInput,
    valueFormValues,
    valueSchema,
} from '@busypeople/app/pages/workspace/labels/schema';

import { describe, expect, it } from 'vitest';

const messages = {
    name: 'bad name',
    short: 'bad short',
    takenName: 'name taken',
    takenShort: 'short taken',
};
const none = { names: [], shorts: [] };

const category = {
    color: '#6b7280',
    description: 'How urgent',
    id: 'k1',
    multiple: false,
    name: 'priority',
    priority: 3,
    short: null,
};

/** The messages of what's refused. */
const errorsOf = (result: { error?: { issues: { message: string }[] } }) =>
    result.error?.issues.map((i) => i.message) ?? [];

describe('label settings schema', () => {
    it('checks names, short names and what is taken', () => {
        const schema = categorySchema(messages, {
            names: ['Area'],
            shorts: ['P'],
        });
        const base = categoryFormValues();
        expect(schema.safeParse({ ...base, name: 'high' }).success).toBe(true);
        expect(errorsOf(schema.safeParse({ ...base, name: 'a b' }))).toEqual([
            'bad name',
        ]);
        expect(errorsOf(schema.safeParse({ ...base, name: 'area' }))).toEqual([
            'name taken',
        ]);
        expect(
            errorsOf(
                schema.safeParse({ ...base, name: 'x', short: 'toolong' }),
            ),
        ).toEqual(['bad short']);
        expect(
            errorsOf(schema.safeParse({ ...base, name: 'x', short: 'p' })),
        ).toEqual(['short taken']);
        expect(schema.safeParse({ ...base, name: '' }).success).toBe(false);
        expect(
            schema.safeParse({ ...base, color: 'red', name: 'x' }).success,
        ).toBe(false);
        expect(
            schema.safeParse({ ...base, name: 'x', priority: 6 }).success,
        ).toBe(false);
    });

    it('trims and normalizes names', () => {
        const parsed = valueSchema(messages, none).parse({
            ...valueFormValues(),
            name: ' catégorie ',
        });
        expect(parsed.name).toBe('catégorie');
    });

    it('leaves an item being edited out of the taken names', () => {
        expect(
            takenNames(
                [
                    { id: 'a', name: 'one', short: 'O' },
                    { id: 'b', name: 'two', short: null },
                ],
                'a',
            ),
        ).toEqual({ names: ['two'], shorts: [] });
    });

    it('creates with what is set only', () => {
        expect(
            toCategoryPostInput({
                ...categoryFormValues(),
                color: '#ABCDEF',
                name: 'priority',
            }),
        ).toEqual({
            color: '#abcdef',
            multiple: false,
            name: 'priority',
            priority: 3,
        });
        expect(
            toValuePostInput({
                ...valueFormValues(),
                name: 'high',
                short: 'H',
            }),
        ).toEqual({ name: 'high', short: 'H' });
    });

    it('patches what changed, emptied fields removed', () => {
        const values = categoryFormValues(category);
        expect(toCategoryPatchInput(values, category)).toEqual({});
        expect(
            toCategoryPatchInput(
                {
                    ...values,
                    color: '',
                    description: '',
                    multiple: true,
                    priority: 0,
                    short: 'P',
                },
                category,
            ),
        ).toEqual({
            color: '',
            description: '',
            multiple: true,
            priority: 0,
            short: 'P',
        });
        const value = {
            color: '#dc2626',
            id: 'v',
            name: 'high',
            position: 2,
            short: 'H',
        };
        expect(
            toValuePatchInput({ ...valueFormValues(value), short: '' }, value),
        ).toEqual({ short: '' });
    });
});
