import { type IForm, readForm } from '@busypeople/lib/chats/forms/read';
import { botFormSchema } from '@busypeople/lib/chats/forms/schema';
import {
    checkForm,
    sameValues,
    shownForm,
    startingValues,
    tidyValues,
} from '@busypeople/lib/chats/forms/values';
import { DateTime } from '@busypeople/lib/time/types';

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'vitest';

/** The cases every app runs, from the server's `pkg/integration/forms`. */
interface ICases {
    answers: { answer: { form?: unknown }; name: string; problems: string[] }[];
    forms: { form: unknown; name: string; problems: string[] }[];
    values: {
        button: string;
        expected?: Record<string, unknown>;
        fields?: Record<string, string[]>;
        form: { groups: { items: { id?: string; validate?: boolean }[] }[] };
        name: string;
        now: string;
        server_only?: boolean;
        values: Record<string, never>;
    }[];
}

const cases = JSON.parse(
    readFileSync(
        path.join(import.meta.dirname, 'protocol/bot-forms-v1.cases.json'),
        'utf8',
    ),
) as ICases;

const text = (en: string) => ({ en_US: en });

/** A form with these items and a button. */
const formOf = (...items: object[]): IForm =>
    readForm({
        groups: [
            { items },
            { items: [{ id: 'send', label: text('Send'), type: 'submit' }] },
        ],
        title: text('Form'),
        version: 1,
    })!;

const issuesOf = (fields: object) => Object.keys(fields).length;

describe('the shared cases', () => {
    it.each(cases.forms.filter((c) => !c.problems.length))(
        'reads the form: $name',
        ({ form }) => {
            if (!readForm(form)) throw new Error('not read');
        },
    );

    // The server refuses the others: only these reach an older app.
    it.each(
        cases.forms.filter((c) =>
            ['another version', 'unknown type'].includes(c.name),
        ),
    )('never shows a part of a form: $name', ({ form }) => {
        if (readForm(form)) throw new Error('read');
    });

    it.each(cases.forms)('never fails on a form: $name', ({ form }) => {
        readForm(form);
    });

    it.each(cases.answers.filter((c) => !c.problems.length && c.answer.form))(
        'reads the form of an answer: $name',
        ({ answer }) => {
            if (!readForm(answer.form)) throw new Error('not read');
        },
    );

    it.concurrent.each(cases.values)('checks values: $name', (c) => {
        const form = readForm(c.form);
        if (!form) throw new Error('not read');
        const button = c.form.groups
            .flatMap((g) => g.items)
            .find((item) => item.id === c.button);
        const options = {
            now: DateTime.fromISO(c.now, { setZone: true }),
            validate: button?.validate,
        };
        const { broken, values } = checkForm(form, c.values, options);
        const parsed = botFormSchema(form, options).safeParse(c.values);
        // What only the server checks passes here.
        const fields = Object.fromEntries(
            Object.entries(c.fields ?? {})
                .map(([id, rules]): [string, string[]] => [
                    id,
                    c.server_only
                        ? rules.filter((r) => r !== 'pattern')
                        : rules,
                ])
                .filter(([, rules]) => rules.length),
        );
        const same = (a: unknown, b: unknown) =>
            JSON.stringify(a) === JSON.stringify(b);
        if (!same(broken, fields)) {
            throw new Error(`broken: ${JSON.stringify(broken)}`);
        }
        // The schema says the first of each.
        const first = Object.fromEntries(
            Object.entries(fields).map(([id, rules]) => [id, rules[0]]),
        );
        const issues = Object.fromEntries(
            (parsed.error?.issues ?? []).map((i) => [i.path[0], i.message]),
        );
        if (!same(issues, first) || parsed.success !== !issuesOf(fields)) {
            throw new Error(`issues: ${JSON.stringify(issues)}`);
        }
        const sorted = (o: object) =>
            Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1));
        if (c.expected && !same(sorted(values), sorted(c.expected))) {
            throw new Error(`values: ${JSON.stringify(values)}`);
        }
        if (parsed.success && !same(parsed.data, values)) {
            throw new Error(`parsed: ${JSON.stringify(parsed.data)}`);
        }
    });
});

describe('shownForm', () => {
    it.concurrent('hides a group and what depends on it', ({ expect }) => {
        const form = readForm({
            groups: [
                { items: [{ id: 'on', label: text('On'), type: 'switch' }] },
                {
                    items: [{ id: 'a', label: text('A'), type: 'text' }],
                    visible_if: { equals: true, input: 'on' },
                },
                {
                    items: [
                        { id: 'send', label: text('Send'), type: 'submit' },
                    ],
                },
            ],
            title: text('Form'),
            version: 1,
        })!;
        const shown = (values: Record<string, boolean>) =>
            shownForm(form, values).groups.map((g) => g.index);
        expect(shown({})).toEqual([0, 2]);
        expect(shown({ on: true })).toEqual([0, 1, 2]);
    });
});

describe('startingValues', () => {
    const form = formOf(
        { id: 'a', label: text('A'), type: 'text', value: 'mine' },
        { id: 'b', label: text('B'), type: 'text' },
        {
            id: 'fixed',
            label: text('Fixed'),
            readonly: true,
            type: 'text',
            value: 'x',
        },
        {
            id: 'more',
            label: text('More'),
            type: 'text',
            value: 'later',
            visible_if: { equals: 'yes', input: 'b' },
        },
    );

    it.concurrent('starts with the values of the inputs', ({ expect }) => {
        expect(startingValues(form)).toEqual({
            a: 'mine',
            fixed: 'x',
            more: 'later',
        });
    });

    it.concurrent('takes back what was submitted', ({ expect }) => {
        // `a` was emptied; `more` wasn't shown.
        expect(startingValues(form, { b: 'typed' })).toEqual({
            b: 'typed',
            fixed: 'x',
            more: 'later',
        });
    });
});

describe('tidyValues', () => {
    it.concurrent('writes phone numbers as they are sent', ({ expect }) => {
        const form = formOf(
            { id: 'phone', label: text('Phone'), type: 'phone' },
            { id: 'name', label: text('Name'), type: 'text' },
        );
        expect(
            tidyValues(form, { name: '00 (a)', phone: '+33 6 12-34.56 78' }),
        ).toEqual({ name: '00 (a)', phone: '+33612345678' });
        expect(tidyValues(form, { phone: '0033 612345678' })).toEqual({
            phone: '+33612345678',
        });
    });
});

describe('sameValues', () => {
    it.concurrent('takes nothing, off and empty for the same', ({ expect }) => {
        expect(sameValues({}, { a: '', b: false, c: [] })).toBe(true);
        expect(sameValues({ a: 'x', b: 1 }, { a: 'x', b: 1 })).toBe(true);
        expect(sameValues({ a: 'x' }, { a: 'y' })).toBe(false);
        expect(sameValues({ a: 0 }, {})).toBe(false);
    });
});
