import { SLUG_OR_EMPTY } from '@busypeople/lib/projects/slug';
import type {
    ProjectgroupsPatchIDInput,
    ProjectgroupsPostInput,
    ProjectgroupsProjectGroupOutput,
} from '@busypeople/server/client/api';
import {
    zProjectgroupsPatchIdInput,
    zProjectgroupsPostInput,
} from '@busypeople/server/zod/zod.gen';

import * as z from 'zod';

/** Reports a blank value as a missing one: the error map translates it. */
function requireValue(value: string, ctx: z.RefinementCtx, path: string) {
    if (value.trim() === '') {
        ctx.addIssue({
            code: 'invalid_type',
            expected: 'string',
            input: undefined,
            path: [path],
        });
    }
}

/** The new project group form: the API's rules, the name required. */
export const groupCreateSchema = z
    .object({
        description: zProjectgroupsPostInput.shape.description.unwrap(),
        lucide_icon: zProjectgroupsPostInput.shape.lucide_icon.unwrap(),
        name: zProjectgroupsPostInput.shape.name,
        private: z.boolean(),
    })
    .superRefine((values, ctx) => requireValue(values.name, ctx, 'name'));

export type GroupCreateFormValues = z.infer<typeof groupCreateSchema>;

/** The form values of a new group: public, no icon. */
export function groupCreateFormValues(): GroupCreateFormValues {
    return { description: '', lucide_icon: '', name: '', private: false };
}

/**
 * The create request for the form values: a blank description or icon,
 * and the default privacy, are left out.
 */
export function toGroupPostInput(
    values: GroupCreateFormValues,
): ProjectgroupsPostInput {
    const input: ProjectgroupsPostInput = { name: values.name.trim() };
    const description = values.description.trim();
    if (description) input.description = description;
    const icon = values.lucide_icon.trim();
    if (icon) input.lucide_icon = icon;
    if (values.private) input.private = true;
    return input;
}

/**
 * A group's settings form: the API's rules, the name and slug required,
 * the slug made of lowercase letters, digits and single hyphens.
 */
export const groupSettingsSchema = z
    .object({
        description: zProjectgroupsPatchIdInput.shape.description
            .unwrap()
            .unwrap(),
        lucide_icon: zProjectgroupsPatchIdInput.shape.lucide_icon
            .unwrap()
            .unwrap(),
        name: zProjectgroupsPatchIdInput.shape.name.unwrap().unwrap(),
        private: z.boolean(),
        slug: zProjectgroupsPatchIdInput.shape.slug
            .unwrap()
            .unwrap()
            .regex(SLUG_OR_EMPTY),
    })
    .superRefine((values, ctx) => {
        requireValue(values.name, ctx, 'name');
        requireValue(values.slug, ctx, 'slug');
    });

export type GroupSettingsFormValues = z.infer<typeof groupSettingsSchema>;

/** The settings form values of a group. */
export function groupSettingsFormValues(
    group: ProjectgroupsProjectGroupOutput,
): GroupSettingsFormValues {
    return {
        description: group.description,
        lucide_icon: group.lucide_icon,
        name: group.name,
        private: group.private,
        slug: group.slug,
    };
}

/**
 * The update request for the form values: the changed fields only. An
 * emptied description or icon is sent empty, which clears it.
 */
export function toGroupPatchInput(
    values: GroupSettingsFormValues,
    group: ProjectgroupsProjectGroupOutput,
): ProjectgroupsPatchIDInput {
    const input: ProjectgroupsPatchIDInput = {};
    const name = values.name.trim();
    if (name !== group.name) input.name = name;
    if (values.slug !== group.slug) input.slug = values.slug;
    const description = values.description.trim();
    if (description !== group.description) input.description = description;
    const icon = values.lucide_icon.trim();
    if (icon !== group.lucide_icon) input.lucide_icon = icon;
    if (values.private !== group.private) input.private = values.private;
    return input;
}
