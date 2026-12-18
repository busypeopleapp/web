import type { Milestone } from '@busypeople/app/pages/workspace/projects/milestones/context';
import { toDueDateInput } from '@busypeople/app/pages/workspace/projects/milestones/create-schema';
import { milestonePatchInput } from '@busypeople/app/pages/workspace/projects/milestones/form';
import { DateTime } from '@busypeople/lib/time/types';
import type { ProjectsPatchMilestoneInput } from '@busypeople/server/client/api';
import { zProjectsPatchMilestoneInput } from '@busypeople/server/zod/zod.gen';

import * as z from 'zod';

/**
 * The properties form of the milestone page: the API's rules, with the due
 * date as a Luxon `DateTime`. The name is required (the API's is optional,
 * since a patch may leave it out) and can't be blank.
 */
export const milestoneDetailsFormSchema = z
    .object({
        dueDate: z
            .custom<DateTime>((value) => DateTime.isDateTime(value))
            .nullable(),
        name: zProjectsPatchMilestoneInput.shape.name.unwrap().unwrap(),
    })
    .superRefine((values, ctx) => {
        if (values.name.trim() === '') {
            // Reported as a missing value: the error map translates it.
            ctx.addIssue({
                code: 'invalid_type',
                expected: 'string',
                input: undefined,
                path: ['name'],
            });
        }
    });

export type MilestoneDetailsFormValues = z.infer<
    typeof milestoneDetailsFormSchema
>;

/** The form values of an existing milestone. */
export function milestoneDetailsFormValues(
    milestone: Pick<Milestone, 'due_date' | 'name'>,
): MilestoneDetailsFormValues {
    return {
        dueDate: milestone.due_date
            ? DateTime.fromISO(milestone.due_date)
            : null,
        name: milestone.name,
    };
}

/**
 * The update request for the form values: only the changed fields, with a
 * trimmed name; `due_date: null` removes the due date. Null when nothing
 * changed. A due date at the same instant as the milestone's, written in
 * another time zone, is unchanged.
 */
export function toMilestonePatchInput(
    milestone: Pick<Milestone, 'due_date' | 'name'>,
    values: MilestoneDetailsFormValues,
): ProjectsPatchMilestoneInput | null {
    const current = milestone.due_date
        ? DateTime.fromISO(milestone.due_date)
        : null;
    const sameDueDate =
        !!current &&
        !!values.dueDate?.isValid &&
        current.toMillis() === values.dueDate.toMillis();
    return milestonePatchInput(milestone, {
        dueDate: sameDueDate
            ? (milestone.due_date ?? null)
            : toDueDateInput(values.dueDate),
        name: values.name,
    });
}
