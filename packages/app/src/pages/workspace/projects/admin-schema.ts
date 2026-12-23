import {
    sprintSettingsErrors,
    sprintSettingsInput,
    sprintSettingsValues,
} from '@busypeople/app/pages/workspace/projects/sprints/form';
import { SLUG_OR_EMPTY } from '@busypeople/lib/projects/slug';
import type {
    ProjectsPatchIDInput,
    StatusesrestStatusPatchBody,
    StatusesrestStatusBody,
    ProjectsProjectOutput,
    StatusesrestTaskStatusOutput,
} from '@busypeople/server/client/api';
import {
    zProjectsPatchIdInput,
    zStatusesrestStatusBody,
} from '@busypeople/server/zod/zod.gen';

import * as z from 'zod';

/** Reports a blank value as a missing one: the error map translates it. */
function requireName(name: string, ctx: z.RefinementCtx, path = 'name') {
    if (name.trim() === '') {
        ctx.addIssue({
            code: 'invalid_type',
            expected: 'string',
            input: undefined,
            path: [path],
        });
    }
}

/**
 * The project properties form of the admin page: the API's rules, with the
 * sprint settings as the sprint fields edit them. The name is required and
 * the sprint settings must be valid while sprints are on.
 */
export const projectAdminSchema = z
    .object({
        description: zProjectsPatchIdInput.shape.description.unwrap().unwrap(),
        lucide_icon: zProjectsPatchIdInput.shape.lucide_icon.unwrap().unwrap(),
        milestones_enabled: z.boolean(),
        name: zProjectsPatchIdInput.shape.name.unwrap(),
        private: z.boolean(),
        slug: zProjectsPatchIdInput.shape.slug
            .unwrap()
            .unwrap()
            .regex(SLUG_OR_EMPTY),
        sprints: z.object({
            beginDate: z.string(),
            enabled: z.boolean(),
            lengthDays: z.string(),
            startDay: zProjectsPatchIdInput.shape.sprint_start_day.unwrap(),
        }),
    })
    .superRefine((values, ctx) => {
        requireName(values.name, ctx);
        requireName(values.slug, ctx, 'slug');
        // The sprint fields show their own messages.
        const sprintErrors = sprintSettingsErrors(values.sprints);
        for (const key of Object.keys(sprintErrors)) {
            ctx.addIssue({
                code: 'custom',
                input: values.sprints,
                path: ['sprints', key],
            });
        }
    });

export type ProjectAdminFormValues = z.infer<typeof projectAdminSchema>;

/** The form values of a project. */
export function projectAdminFormValues(
    project: ProjectsProjectOutput,
): ProjectAdminFormValues {
    return {
        description: project.description ?? '',
        lucide_icon: project.lucide_icon ?? '',
        milestones_enabled: project.milestones_enabled,
        name: project.name,
        private: project.private,
        slug: project.slug,
        sprints: sprintSettingsValues(project),
    };
}

/** Whether the form values differ from the project. */
export function isProjectAdminDirty(
    values: ProjectAdminFormValues,
    project: ProjectsProjectOutput,
): boolean {
    return (
        values.name !== project.name ||
        values.slug !== project.slug ||
        values.description !== (project.description ?? '') ||
        values.lucide_icon !== (project.lucide_icon ?? '') ||
        values.private !== project.private ||
        values.milestones_enabled !== project.milestones_enabled ||
        Object.keys(sprintSettingsInput(values.sprints, project)).length > 0
    );
}

/**
 * The update request for the form values: every property, a blank
 * description or icon cleared (null), the slug when changed, and the changed
 * sprint settings.
 */
export function toProjectPatchInput(
    values: ProjectAdminFormValues,
    project: ProjectsProjectOutput,
): ProjectsPatchIDInput {
    return {
        description: values.description.trim() || null,
        lucide_icon: values.lucide_icon.trim() || null,
        milestones_enabled: values.milestones_enabled,
        name: values.name,
        private: values.private,
        ...(values.slug === project.slug ? {} : { slug: values.slug }),
        ...sprintSettingsInput(values.sprints, project),
    };
}

/**
 * A task status form (a status row or the new status form): the API's
 * rules. The name is required, and the status must be reachable: from todo
 * or after at least one other status (the page shows its own hint).
 */
export const taskStatusSchema = z
    .object({
        after_statuses: zStatusesrestStatusBody.shape.after_statuses.unwrap(),
        color: zStatusesrestStatusBody.shape.color.unwrap(),
        completes: z.boolean(),
        from_todo: z.boolean(),
        name: zStatusesrestStatusBody.shape.name,
    })
    .superRefine((values, ctx) => {
        requireName(values.name, ctx);
        if (isTaskStatusUnreachable(values)) {
            ctx.addIssue({
                code: 'custom',
                input: values.after_statuses,
                path: ['after_statuses'],
            });
        }
    });

export type TaskStatusFormValues = z.infer<typeof taskStatusSchema>;

/** The form values of a status, or of a new one (from todo). */
export function taskStatusFormValues(
    status?: StatusesrestTaskStatusOutput,
): TaskStatusFormValues {
    return {
        after_statuses: status?.after_statuses ?? [],
        color: status?.color ?? '',
        completes: status?.completes ?? false,
        from_todo: status?.from_todo ?? true,
        name: status?.name ?? '',
    };
}

/** No task could reach the status: not from todo, after no status. */
export function isTaskStatusUnreachable(
    values: Pick<TaskStatusFormValues, 'after_statuses' | 'from_todo'>,
): boolean {
    return !values.from_todo && values.after_statuses.length === 0;
}

/** `ids` with `id` added, or removed when already there. */
export function toggleTaskStatusId(ids: string[], id: string): string[] {
    return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
}

function sameSet(a: string[], b: string[]): boolean {
    if (a.length !== b.length) {
        return false;
    }
    const sa = new Set(a);
    return b.every((id) => sa.has(id));
}

/** Whether the form values differ from the status. */
export function isTaskStatusDirty(
    values: TaskStatusFormValues,
    status: StatusesrestTaskStatusOutput,
): boolean {
    return (
        values.name !== status.name ||
        values.color !== (status.color ?? '') ||
        values.completes !== status.completes ||
        values.from_todo !== status.from_todo ||
        !sameSet(values.after_statuses, status.after_statuses)
    );
}

/** The create request for the form values; a blank color is left out. */
export function toTaskStatusPostInput(
    values: TaskStatusFormValues,
): StatusesrestStatusBody {
    return {
        after_statuses: values.after_statuses,
        color: values.color.trim() || undefined,
        completes: values.completes,
        from_todo: values.from_todo,
        name: values.name,
    };
}

/** The update request for the form values; an empty color clears it. */
export function toTaskStatusPatchInput(
    values: TaskStatusFormValues,
): StatusesrestStatusPatchBody {
    return {
        after_statuses: values.after_statuses,
        color: values.color || null,
        completes: values.completes,
        from_todo: values.from_todo,
        name: values.name,
    };
}
