import {
    exportSchema,
    importSchema,
    levelSchema,
    nameSchema,
    newPageSchema,
    projectSchema,
    ROOT_TARGET,
    targetSchema,
    toName,
} from '@busypeople/app/pages/workspace/docs/schema';

import { describe, expect, it } from 'vitest';

describe('nameSchema', () => {
    it('accepts a name', () => {
        expect(nameSchema.safeParse({ name: 'Specs' }).success).toBe(true);
    });

    it('refuses a blank name as missing', () => {
        const result = nameSchema.safeParse({ name: '   ' });
        expect(result.success).toBe(false);
        expect(result.error?.issues[0]?.code).toBe('invalid_type');
    });

    it('refuses a name over 256 characters', () => {
        expect(nameSchema.safeParse({ name: 'a'.repeat(257) }).success).toBe(
            false,
        );
    });
});

describe('toName', () => {
    it('trims the name', () => {
        expect(toName({ name: '  Specs ' })).toBe('Specs');
    });
});

describe('levelSchema', () => {
    it('accepts a level', () => {
        expect(levelSchema.safeParse({ level: 'manage' }).success).toBe(true);
    });

    it('refuses an unknown level', () => {
        expect(levelSchema.safeParse({ level: 'owner' }).success).toBe(false);
    });
});

describe('targetSchema', () => {
    it('needs a folder or the root', () => {
        expect(targetSchema.safeParse({ target: '' }).success).toBe(false);
        expect(targetSchema.safeParse({ target: ROOT_TARGET }).success).toBe(
            true,
        );
    });
});

describe('projectSchema', () => {
    it('needs a project', () => {
        expect(projectSchema.safeParse({ project: '' }).success).toBe(false);
        expect(projectSchema.safeParse({ project: 'p' }).success).toBe(true);
    });
});

describe('page from a template', () => {
    it('needs a name, a template only when picked', () => {
        expect(
            newPageSchema.safeParse({ name: 'Plan', template: '' }).success,
        ).toBe(true);
        expect(
            newPageSchema.safeParse({ name: ' ', template: 't1' }).success,
        ).toBe(false);
        expect(
            newPageSchema.safeParse({ name: 'Plan', template: 't1' }).success,
        ).toBe(true);
    });
});

describe('importSchema', () => {
    const schema = importSchema({ format: 'format', size: 'size' });
    const file = (name: string, bytes = 3) =>
        new File(['x'.repeat(bytes)], name, { type: '' });
    const values = (
        more: Partial<{
            content: string;
            file: File | null;
            source: 'file' | 'paste';
        }>,
    ) => ({
        content: '',
        file: null,
        format: 'markdown' as const,
        name: '',
        source: 'file' as const,
        ...more,
    });
    const issue = (more: Parameters<typeof values>[0]) =>
        schema.safeParse(values(more)).error?.issues[0];

    it('takes a Markdown or HTML file, a name or none', () => {
        expect(schema.safeParse(values({ file: file('a.md') })).success).toBe(
            true,
        );
        expect(
            schema.safeParse({
                ...values({ file: file('a.html') }),
                name: 'Plan',
            }).success,
        ).toBe(true);
    });

    it('needs a file', () => {
        expect(issue({})?.code).toBe('invalid_type');
    });

    it('refuses another format, or over 1 MiB', () => {
        expect(issue({ file: file('a.pdf') })?.message).toBe('format');
        expect(issue({ file: file('a.md', 1024 * 1024 + 1) })?.message).toBe(
            'size',
        );
    });

    it('takes pasted text instead, not blank, up to 1 MiB', () => {
        expect(
            schema.safeParse(values({ content: '# Plan', source: 'paste' }))
                .success,
        ).toBe(true);
        expect(issue({ content: '  ', source: 'paste' })?.code).toBe(
            'invalid_type',
        );
        expect(
            issue({ content: 'é'.repeat(600_000), source: 'paste' })?.message,
        ).toBe('size');
    });
});

describe('exportSchema', () => {
    it('takes a format and its options', () => {
        expect(
            exportSchema.safeParse({
                comments: true,
                format: 'pdf',
                paper: 'letter',
                toc: false,
            }).success,
        ).toBe(true);
    });

    it('refuses an unknown format or paper', () => {
        expect(
            exportSchema.safeParse({
                comments: false,
                format: 'odt',
                paper: 'a4',
                toc: false,
            }).success,
        ).toBe(false);
        expect(
            exportSchema.safeParse({
                comments: false,
                format: 'pdf',
                paper: 'a3',
                toc: false,
            }).success,
        ).toBe(false);
    });
});
