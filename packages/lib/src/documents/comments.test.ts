import { isEmptyComment } from '@busypeople/lib/documents/comments';

import { describe, expect, it } from 'vitest';

const doc = (...content: object[]) => ({
    content: [{ content, type: 'paragraph' }],
    type: 'doc',
});

describe('isEmptyComment', () => {
    it('is empty without text', () => {
        expect(isEmptyComment(null)).toBe(true);
        expect(isEmptyComment({ type: 'doc' })).toBe(true);
        expect(isEmptyComment(doc())).toBe(true);
        expect(isEmptyComment(doc({ text: '   ', type: 'text' }))).toBe(true);
    });

    it('says something with text, a mention, an image or a custom emoji', () => {
        expect(isEmptyComment(doc({ text: 'Ok', type: 'text' }))).toBe(false);
        expect(
            isEmptyComment(doc({ attrs: { id: 'u1' }, type: 'mention' })),
        ).toBe(false);
        expect(
            isEmptyComment({ content: [{ type: 'image' }], type: 'doc' }),
        ).toBe(false);
        expect(
            isEmptyComment(
                doc({
                    attrs: { shortcode: 'party_parrot' },
                    type: 'customEmoji',
                }),
            ),
        ).toBe(false);
    });
});
