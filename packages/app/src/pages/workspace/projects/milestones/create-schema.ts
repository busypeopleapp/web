import { milestonePostInput } from '@busypeople/app/pages/workspace/projects/milestones/form';
import { DateTime } from '@busypeople/lib/time/types';
import type { ProjectsPostMilestoneInput } from '@busypeople/server/client/api';
import { zProjectsPostMilestoneInput } from '@busypeople/server/zod/zod.gen';
import type { RichTextEditorValue } from '@busypeople/ui/components/rich-text-editor';

import * as z from 'zod';

/**
 * A milestone name: the API's rules, and not blank once trimmed (reported as
 * a missing value, which the error map translates).
 */
export const milestoneNameSchema =
    zProjectsPostMilestoneInput.shape.name.superRefine((name, ctx) => {
        if (name.trim() === '') {
            ctx.addIssue({
                code: 'invalid_type',
                expected: 'string',
                input: undefined,
            });
        }
    });

/**
 * The new milestone form: the API's rules, the due date as a Luxon
 * `DateTime` and the description as a rich text value. The name can't be
 * blank.
 */
export const milestoneCreateFormSchema = z.object({
    description: z.custom<RichTextEditorValue>().nullable(),
    dueDate: z
        .custom<DateTime>((value) => DateTime.isDateTime(value))
        .nullable(),
    name: milestoneNameSchema,
});

export type MilestoneCreateFormValues = z.infer<
    typeof milestoneCreateFormSchema
>;

/** The form values of a new milestone. */
export function milestoneCreateFormValues(): MilestoneCreateFormValues {
    return { description: null, dueDate: null, name: '' };
}

/** A due date as the API takes it: an ISO timestamp, or null. */
export function toDueDateInput(dueDate: DateTime | null): string | null {
    return dueDate?.toISO() ?? null;
}

/**
 * The create request for the form values, without the description (it is
 * attached once the milestone exists). The name is trimmed.
 */
export function toMilestonePostInput(
    values: MilestoneCreateFormValues,
): ProjectsPostMilestoneInput {
    return milestonePostInput({
        dueDate: toDueDateInput(values.dueDate),
        name: values.name,
    });
}
