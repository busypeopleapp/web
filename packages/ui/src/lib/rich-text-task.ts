import { zProjectsPostTaskInput } from '@busypeople/server/zod/zod.gen';

import * as z from 'zod';

/**
 * Where a task made from a to-do goes: its project, and in a task's
 * description, that task (it becomes a subtask), in a milestone's, that
 * milestone.
 */
export interface ITodoTaskDefaults {
    milestone?: string;
    parent?: string;
    project: string;
}

/**
 * Turning a to-do into a task: its name (the to-do's text) and the
 * project it goes in.
 */
export const todoTaskSchema = z
    .object({
        name: zProjectsPostTaskInput.shape.name,
        project: z.string(),
    })
    .superRefine((values, ctx) => {
        // Blank: reported as missing, the error map translates it.
        for (const field of ['name', 'project'] as const) {
            if (values[field].trim() === '') {
                ctx.addIssue({
                    code: 'invalid_type',
                    expected: 'string',
                    input: undefined,
                    path: [field],
                });
            }
        }
    });
export type TodoTaskValues = z.infer<typeof todoTaskSchema>;

/** A to-do's text as a task name: one line, at most 256 characters. */
export function todoTaskName(text: string): string {
    return text.replace(/\s+/g, ' ').trim().slice(0, 256);
}

/** Linking a to-do to a task that exists: the task picked. */
export const todoLinkSchema = z
    .object({ task: z.string() })
    .superRefine((values, ctx) => {
        // None picked: reported as missing, the error map translates it.
        if (values.task === '') {
            ctx.addIssue({
                code: 'invalid_type',
                expected: 'string',
                input: undefined,
                path: ['task'],
            });
        }
    });
export type TodoLinkValues = z.infer<typeof todoLinkSchema>;
