import {
    sprintSettingsErrors,
    sprintSettingsInput,
    sprintSettingsValues,
} from '@busypeople/app/pages/workspace/projects/sprints/form';
import type { ProjectsPostInput } from '@busypeople/server/client/api';
import {
    zProjectsPostInput,
    zWorkspacesWorkspaceMembersOutput,
} from '@busypeople/server/zod/zod.gen';

import * as z from 'zod';

// The fields a picked member has (see `PickedMember`).
const zMember = zWorkspacesWorkspaceMembersOutput.shape.list.element.pick({
    email: true,
    first_name: true,
    is_admin: true,
    last_name: true,
    nickname: true,
    since: true,
    title: true,
    user_id: true,
});

/**
 * The group field's value for a project in no group (a select item can't
 * have an empty value).
 */
export const NO_GROUP = 'none';

/** The workspace members picked as admins or members of the new project. */
export type ProjectCreateMember = z.infer<typeof zMember>;

/**
 * The project creation form: the API's rules, with the sprint settings as
 * the sprint fields edit them and the picked admins and members (kept whole
 * for their labels). The sprint settings must be valid while sprints are
 * on, and a user can't be both an admin and a member.
 */
export const projectCreateSchema = z
    .object({
        admins: z.array(zMember),
        // A project group's id, or `NO_GROUP`.
        group: z.string(),
        lucide_icon: zProjectsPostInput.shape.lucide_icon,
        members: z.array(zMember),
        milestones_enabled: z.boolean(),
        name: zProjectsPostInput.shape.name,
        private: z.boolean(),
        sprints: z.object({
            beginDate: z.string(),
            enabled: z.boolean(),
            lengthDays: z.string(),
            startDay: zProjectsPostInput.shape.sprint_start_day.unwrap(),
        }),
    })
    .superRefine((values, ctx) => {
        // Reported as missing values: the error map translates them.
        if (values.name.trim() === '') {
            ctx.addIssue({
                code: 'invalid_type',
                expected: 'string',
                input: undefined,
                path: ['name'],
            });
        }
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

export type ProjectCreateFormValues = z.infer<typeof projectCreateSchema>;

/** The form values of a new project, in `group` (by default in none). */
export function projectCreateFormValues(
    group: string = NO_GROUP,
): ProjectCreateFormValues {
    return {
        admins: [],
        group,
        lucide_icon: undefined,
        members: [],
        milestones_enabled: false,
        name: '',
        private: false,
        sprints: sprintSettingsValues(),
    };
}

/** The users picked both as admins and as members. */
export function projectCreateConflicts(
    values: Pick<ProjectCreateFormValues, 'admins' | 'members'>,
): ProjectCreateMember[] {
    const memberIds = new Set(values.members.map((u) => u.user_id));
    return values.admins.filter((u) => memberIds.has(u.user_id));
}

/** `users` with `user` added, unless already there. */
export function addProjectCreateMember(
    users: ProjectCreateMember[],
    user: ProjectCreateMember,
): ProjectCreateMember[] {
    return users.some((u) => u.user_id === user.user_id)
        ? users
        : [...users, user];
}

/**
 * The create request for the form values. Options left at their default
 * (no group, no icon, public, no milestones, no admins or members) are
 * left out.
 */
export function toProjectPostInput(
    values: ProjectCreateFormValues,
): ProjectsPostInput {
    const input: ProjectsPostInput = {
        name: values.name,
        ...sprintSettingsInput(values.sprints),
    };
    if (values.group !== NO_GROUP) {
        input.group = values.group;
    }
    const icon = values.lucide_icon?.trim();
    if (icon) {
        input.lucide_icon = icon;
    }
    if (values.milestones_enabled) {
        input.milestones_enabled = true;
    }
    if (values.private) {
        input.private = true;
    }
    if (values.admins.length > 0) {
        input.admins = values.admins.map((u) => u.user_id);
    }
    if (values.members.length > 0) {
        input.members = values.members.map((u) => u.user_id);
    }
    return input;
}
