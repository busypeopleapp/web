import { isEmptyComment } from '@busypeople/lib/documents/comments';

import * as z from 'zod';

/** A comment being written: its body, a document of the comment profile. */
export const commentSchema = z
    .object({ content: z.custom<null | Record<string, unknown>>() })
    .superRefine((values, ctx) => {
        // Nothing said: reported as missing, the error map translates it.
        if (isEmptyComment(values.content)) {
            ctx.addIssue({
                code: 'invalid_type',
                expected: 'object',
                input: undefined,
                path: ['content'],
            });
        }
    });
export type CommentValues = z.infer<typeof commentSchema>;

/** An empty comment. */
export const COMMENT_DEFAULTS: CommentValues = { content: null };
