import {
    captionAttributes,
    captionSchema,
    captionValues,
    DESCRIPTION_MAX,
    isCaptioned,
    TITLE_MAX,
} from '@busypeople/lib/documents/captions';

import { describe, expect, it } from 'vitest';

describe('captions', () => {
    it('knows the captioned blocks', () => {
        expect(isCaptioned('diagram')).toBe(true);
        expect(isCaptioned('table')).toBe(true);
        expect(isCaptioned('paragraph')).toBe(false);
    });

    it('bounds the title and description', () => {
        expect(
            captionSchema.safeParse({
                description: 'x'.repeat(DESCRIPTION_MAX),
                title: 'x'.repeat(TITLE_MAX),
            }).success,
        ).toBe(true);
        expect(
            captionSchema.safeParse({
                description: '',
                title: 'x'.repeat(TITLE_MAX + 1),
            }).success,
        ).toBe(false);
    });

    it('reads and writes them, blank as none', () => {
        expect(captionValues({ title: 'Flow' })).toEqual({
            description: '',
            title: 'Flow',
        });
        expect(
            captionAttributes({ description: ' a\nb \n', title: '  ' }),
        ).toEqual({ description: 'a\nb', title: null });
    });
});
