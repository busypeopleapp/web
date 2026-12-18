import { DateTime } from '@busypeople/lib/time/types';
import { zProjectsPatchTaskInput } from '@busypeople/server/zod/zod.gen';

import * as z from 'zod';

const patch = zProjectsPatchTaskInput.shape;

/**
 * A task name: the API's rules, and not blank. A blank name is reported as
 * a missing value, so the error map translates it.
 */
const taskNameSchema = patch.name
    .unwrap()
    .unwrap()
    .superRefine((name, ctx) => {
        if (name.trim() === '') {
            ctx.addIssue({
                code: 'invalid_type',
                expected: 'string',
                input: undefined,
            });
        }
    });

/**
 * The task fields edited in place, by the task page and the board's task
 * panel, so both validate them the same way: the API's rules, the due date
 * as a Luxon `DateTime` (null for none), null for no assignee,
 * milestone or sprint, and the label value ids (empty for none).
 */
export const taskFieldsSchema = z.object({
    assignee: patch.assignee.unwrap(),
    dueDate: z
        .custom<DateTime>((value) => DateTime.isDateTime(value))
        .nullable(),
    labels: patch.labels.unwrap().unwrap(),
    milestone: patch.milestone.unwrap(),
    name: taskNameSchema,
    sprint: patch.sprint.unwrap(),
});

export type TaskFields = z.infer<typeof taskFieldsSchema>;

/**
 * Validates one task field before it is saved on its own.
 *
 * @returns The message of the first problem, or undefined when valid.
 */
export function taskFieldError<K extends keyof TaskFields>(
    field: K,
    value: TaskFields[K],
): string | undefined {
    const result = taskFieldsSchema.shape[field].safeParse(value);
    return result.success ? undefined : result.error.issues[0]?.message;
}
