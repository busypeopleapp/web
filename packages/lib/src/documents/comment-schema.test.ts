import {
    COMMENT_DEFAULTS,
    commentSchema,
} from '@busypeople/lib/documents/comment-schema';

import { describe, expect, it } from 'vitest';

describe('comment schema', () => {
    it('needs something said', () => {
        expect(commentSchema.safeParse(COMMENT_DEFAULTS).success).toBe(false);
        expect(
            commentSchema.safeParse({
                content: { content: [{ type: 'paragraph' }], type: 'doc' },
            }).success,
        ).toBe(false);
    });

    it('takes text', () => {
        expect(
            commentSchema.safeParse({
                content: {
                    content: [
                        {
                            content: [{ text: 'Looks good', type: 'text' }],
                            type: 'paragraph',
                        },
                    ],
                    type: 'doc',
                },
            }).success,
        ).toBe(true);
    });
});
