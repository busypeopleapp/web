import { hasContent } from '@busypeople/app/pages/workspace/projects/milestones/rich-text';
import { DateTime } from '@busypeople/lib/time/types';
import type {
    ProjectsPostTaskInput,
    WorkspacesWorkspaceMemberOutput,
} from '@busypeople/server/client/api';
import { zProjectsPostTaskInput } from '@busypeople/server/zod/zod.gen';
import type { RichTextEditorValue } from '@busypeople/ui/components/rich-text-editor';

import * as z from 'zod';

/** A workspace member, as the assignee picker gives it. */
type Member = WorkspacesWorkspaceMemberOutput;

/**
 * The new task form: the API's rules, the assignee as the picked member (to
 * show their name), the due date as a Luxon `DateTime` and the description
 * as a rich text value. The name can't be blank.
 */
export const taskCreateFormSchema = z
    .object({
        assignee: z.custom<Member>().nullable(),
        description: z.custom<RichTextEditorValue>().nullable(),
        dueDate: z
            .custom<DateTime>((value) => DateTime.isDateTime(value))
            .nullable(),
        labels: zProjectsPostTaskInput.shape.labels.unwrap(),
        milestone: zProjectsPostTaskInput.shape.milestone.unwrap().nullable(),
        name: zProjectsPostTaskInput.shape.name,
        sprint: zProjectsPostTaskInput.shape.sprint.unwrap().nullable(),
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

export type TaskCreateFormValues = z.infer<typeof taskCreateFormSchema>;

/** The form values of a new task, in `sprint` by default. */
export function taskCreateFormValues(
    sprint: number | null,
): TaskCreateFormValues {
    return {
        assignee: null,
        description: null,
        dueDate: null,
        labels: [],
        milestone: null,
        name: '',
        sprint,
    };
}

/** A due date as the API takes it: an ISO timestamp, or undefined. */
export function toDueDateInput(dueDate: DateTime | null): string | undefined {
    return dueDate?.toISO() ?? undefined;
}

/** What the project has turned on. */
export interface ITaskPostInputOptions {
    milestonesEnabled: boolean;
    sprintsEnabled: boolean;
}

/**
 * The create request for the form values. The milestone and the sprint
 * are left out when the project doesn't use them, the labels when there
 * are none, the description when it's empty.
 */
export function toTaskPostInput(
    values: TaskCreateFormValues,
    options: ITaskPostInputOptions,
): ProjectsPostTaskInput {
    const input: ProjectsPostTaskInput = { name: values.name };
    if (values.assignee) {
        input.assignee = values.assignee.user_id;
    }
    const dueDate = toDueDateInput(values.dueDate);
    if (dueDate) {
        input.due_date = dueDate;
    }
    if (options.milestonesEnabled && values.milestone) {
        input.milestone = values.milestone;
    }
    if (options.sprintsEnabled && values.sprint !== null) {
        input.sprint = values.sprint;
    }
    if (values.labels.length > 0) {
        input.labels = values.labels;
    }
    // The server creates the description document with the task.
    if (values.description && hasContent(values.description)) {
        input.description = values.description;
    }
    return input;
}
