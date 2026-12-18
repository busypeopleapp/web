import { memberPosition } from '@busypeople/lib/members/names';
import {
    DEFAULT_MEMBER_NAMING,
    type IMemberNaming,
    withoutUnusedNames,
} from '@busypeople/lib/members/naming';
import type {
    WorkspacesPatchMemberInput,
    WorkspacesPostMemberInput,
    WorkspacesWorkspaceMemberOutput,
} from '@busypeople/server/client/api';
import { zWorkspacesPostMemberInput } from '@busypeople/server/zod/zod.gen';

import * as z from 'zod';

const post = zWorkspacesPostMemberInput.shape;

/** A member's names and position in the workspace, as the forms edit them. */
const names = {
    first_name: post.first_name,
    last_name: post.last_name,
    middle_name: post.middle_name.unwrap().unwrap(),
    nickname: post.nickname.unwrap().unwrap(),
    position: post.position.unwrap().unwrap(),
    title: post.title.unwrap().unwrap(),
};

/** First and last name can't be blank: reported as missing values. */
function requireNames(
    values: { first_name: string; last_name: string },
    ctx: z.RefinementCtx,
) {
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
}

/** The names form of a member. */
export const memberNamesSchema = z.object(names).superRefine(requireNames);
export type MemberNamesValues = z.infer<typeof memberNamesSchema>;

/**
 * The add form: who (their email), their names here, the language of a
 * new account (`default`: the workspace's), whether they're an admin, and
 * the projects and groups they start in.
 */
export const memberAddSchema = z
    .object({
        ...names,
        admin: z.boolean(),
        email: post.email,
        groups: post.groups.unwrap(),
        locale: z.union([post.locale.unwrap(), z.literal('default')]),
        projects: post.projects.unwrap(),
    })
    .superRefine(requireNames);
export type MemberAddValues = z.infer<typeof memberAddSchema>;

export const memberAddDefaults: MemberAddValues = {
    admin: false,
    email: '',
    first_name: '',
    groups: [],
    last_name: '',
    locale: 'default',
    middle_name: '',
    nickname: '',
    position: '',
    projects: [],
    title: '',
};

/** The names form filled with a member's names. */
export function memberNamesOf(
    member: WorkspacesWorkspaceMemberOutput,
): MemberNamesValues {
    return {
        first_name: member.first_name ?? '',
        last_name: member.last_name ?? '',
        middle_name: member.middle_name ?? '',
        nickname: member.nickname ?? '',
        position: memberPosition(member),
        title: member.title ?? '',
    };
}

/** The add request: trimmed, without the optional names left empty. */
export function toMemberPostInput(
    values: MemberAddValues,
    naming: IMemberNaming = DEFAULT_MEMBER_NAMING,
): WorkspacesPostMemberInput {
    const optional = (v: string) => v.trim() || undefined;
    return withoutUnusedNames(
        {
            admin: values.admin || undefined,
            email: values.email.trim(),
            first_name: values.first_name.trim(),
            groups: values.groups.length ? values.groups : undefined,
            last_name: values.last_name.trim(),
            locale: values.locale === 'default' ? undefined : values.locale,
            middle_name: optional(values.middle_name),
            nickname: optional(values.nickname),
            position: optional(values.position),
            projects: values.projects.length ? values.projects : undefined,
            title: optional(values.title),
        },
        naming,
    );
}

/**
 * The edit request: only the names that changed, trimmed. An optional
 * name emptied is sent as "" (cleared); first and last name are required
 * by the form.
 */
export function toMemberPatchInput(
    member: WorkspacesWorkspaceMemberOutput,
    values: MemberNamesValues,
    naming: IMemberNaming = DEFAULT_MEMBER_NAMING,
): WorkspacesPatchMemberInput {
    const before = memberNamesOf(member);
    const out: WorkspacesPatchMemberInput = {};
    for (const key of Object.keys(names) as (keyof MemberNamesValues)[]) {
        const next = values[key].trim();
        if (next !== before[key]) out[key] = next;
    }
    return withoutUnusedNames(out, naming);
}
