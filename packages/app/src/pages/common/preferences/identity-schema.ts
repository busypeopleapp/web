import {
    DEFAULT_MEMBER_NAMING,
    type IMemberNaming,
    withoutUnusedNames,
} from '@busypeople/lib/members/naming';
import { zWorkspacesPatchMemberInput } from '@busypeople/server/zod/zod.gen';

import * as z from 'zod';

const patch = zWorkspacesPatchMemberInput.shape;

/**
 * The member's names in the workspace, as the identity form edits them:
 * the server's lengths, first and last names required.
 */
export const identitySchema = z
    .object({
        first_name: patch.first_name.unwrap().unwrap(),
        last_name: patch.last_name.unwrap().unwrap(),
        middle_name: patch.middle_name.unwrap().unwrap(),
        nickname: patch.nickname.unwrap().unwrap(),
        title: patch.title.unwrap().unwrap(),
    })
    .superRefine((values, ctx) => {
        // The first and last names can't be cleared: reported as missing,
        // the error map says it.
        for (const key of ['first_name', 'last_name'] as const) {
            if (values[key].trim() === '') {
                ctx.addIssue({
                    code: 'invalid_type',
                    expected: 'string',
                    input: undefined,
                    path: [key],
                });
            }
        }
    });
export type IdentityValues = z.infer<typeof identitySchema>;

/** The form's values from a member (missing names: empty). */
export function identityValues(member: {
    first_name?: string;
    last_name?: string;
    middle_name?: string;
    nickname?: string;
    title?: string;
}): IdentityValues {
    return {
        first_name: member.first_name ?? '',
        last_name: member.last_name ?? '',
        middle_name: member.middle_name ?? '',
        nickname: member.nickname ?? '',
        title: member.title ?? '',
    };
}

/**
 * What to send: every name trimmed; an empty one clears it (but the first
 * and last names, required). Not the civility or nickname the workspace
 * doesn't use.
 */
export function toIdentityInput(
    values: IdentityValues,
    naming: IMemberNaming = DEFAULT_MEMBER_NAMING,
): z.infer<typeof zWorkspacesPatchMemberInput> {
    return withoutUnusedNames(
        {
            first_name: values.first_name.trim(),
            last_name: values.last_name.trim(),
            middle_name: values.middle_name.trim(),
            nickname: values.nickname.trim(),
            title: values.title.trim(),
        },
        naming,
    );
}
