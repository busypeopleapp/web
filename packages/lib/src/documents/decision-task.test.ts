import {
    decisionTaskDescription,
    decisionTaskName,
} from '@busypeople/lib/documents/decision-task';

import { describe, expect, it } from 'vitest';

describe('decisionTaskName', () => {
    it('is the first line of the note, 256 characters at most', () => {
        expect(decisionTaskName('\n  Add   the prices \nThen the dates')).toBe(
            'Add the prices',
        );
        expect(decisionTaskName('x'.repeat(1000))).toHaveLength(256);
        expect(decisionTaskName(null)).toBe('');
    });
});

describe('decisionTaskDescription', () => {
    const text = (value: string) => ({
        content: [{ text: value, type: 'text' }],
        type: 'paragraph',
    });

    it('holds who asked, the page and the whole note', () => {
        expect(
            decisionTaskDescription({
                document: 'p1',
                intro: 'Joe asked for changes.',
                note: 'Add the prices\n\nThen the dates',
            }).content,
        ).toEqual([
            text('Joe asked for changes.'),
            { attrs: { document: 'p1' }, type: 'pageLink' },
            {
                content: [text('Add the prices'), text('Then the dates')],
                type: 'blockquote',
            },
        ]);
    });

    it('has no empty quote without a note', () => {
        const { content } = decisionTaskDescription({
            document: 'p1',
            intro: 'Joe asked for changes.',
            note: ' \n',
        });
        expect(content.map((node) => node.type)).toEqual([
            'paragraph',
            'pageLink',
        ]);
    });
});
