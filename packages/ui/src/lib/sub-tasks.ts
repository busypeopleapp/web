import { zProjectsPostTaskInput } from '@busypeople/server/zod/zod.gen';

import * as z from 'zod';

/** Adding a subtask in place: its name only. */
export const subTaskQuickAddSchema = z
    .object({ name: zProjectsPostTaskInput.shape.name })
    .superRefine((values, ctx) => {
        // Blank: reported as missing, the error map translates it.
        if (values.name.trim() === '') {
            ctx.addIssue({
                code: 'invalid_type',
                expected: 'string',
                input: undefined,
                path: ['name'],
            });
        }
    });

export type SubTaskQuickAddValues = z.infer<typeof subTaskQuickAddSchema>;
