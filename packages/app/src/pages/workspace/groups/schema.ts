import type {
    WorkspacesGroupOutput,
    WorkspacesPatchGroupInput,
    WorkspacesPostGroupInput,
} from '@busypeople/server/client/api';
import { zWorkspacesPostGroupInput } from '@busypeople/server/zod/zod.gen';

import * as z from 'zod';

const post = zWorkspacesPostGroupInput.shape;

/** A group's name and description, as its form edits them. */
export const groupSchema = z
    .object({
        description: post.description.unwrap().unwrap(),
        name: post.name,
    })
    .superRefine((values, ctx) => {
        // A blank name: reported as missing, the error map translates it.
        if (values.name.trim() === '') {
            ctx.addIssue({
                code: 'invalid_type',
                expected: 'string',
                input: undefined,
                path: ['name'],
            });
        }
    });
export type GroupValues = z.infer<typeof groupSchema>;

export const emptyGroup: GroupValues = { description: '', name: '' };

/** The form filled with a group. */
export function groupValues(group: WorkspacesGroupOutput): GroupValues {
    return { description: group.description ?? '', name: group.name };
}

/** The creation request: trimmed, without an empty description. */
export function toGroupPostInput(
    values: GroupValues,
): WorkspacesPostGroupInput {
    return {
        description: values.description.trim() || undefined,
        name: values.name.trim(),
    };
}

/**
 * The change request: only what changed, trimmed. An emptied description
 * is sent as "" (cleared).
 */
export function toGroupPatchInput(
    group: WorkspacesGroupOutput,
    values: GroupValues,
): WorkspacesPatchGroupInput {
    const before = groupValues(group);
    const out: WorkspacesPatchGroupInput = {};
    const name = values.name.trim();
    const description = values.description.trim();
    if (name !== before.name) out.name = name;
    if (description !== before.description) out.description = description;
    return out;
}
