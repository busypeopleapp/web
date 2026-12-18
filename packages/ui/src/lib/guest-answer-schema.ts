import { zGuestPutEventAnswerInput } from '@busypeople/server/zod/zod.gen';

import * as z from 'zod';

/** The answer of someone invited by email. */
export const guestAnswerSchema = z.object({
    answer: zGuestPutEventAnswerInput.shape.answer,
    comment: zGuestPutEventAnswerInput.shape.comment.unwrap(),
});
export type IGuestAnswerValues = z.infer<typeof guestAnswerSchema>;
