import {
    DEFAULT_MEMBER_NAMING,
    type IMemberNaming,
    withoutUnusedNames,
} from '@busypeople/lib/members/naming';
import type {
    UsersPatchByIDInput,
    UsersPatchNamesByIDInput,
    UsersPostInput,
    UsersUserDetailsOutput,
} from '@busypeople/server/client/api';
import {
    zUsersPatchByIdInput,
    zUsersPatchNamesByIdInput,
    zUsersPostInput,
    zWorkspacesPostMemberInput,
} from '@busypeople/server/zod/zod.gen';

import * as z from 'zod';

/**
 * The create form: the user's email, whether to make it an admin, and the
 * workspaces to add it to, with its names there.
 */
export const userCreateFormSchema = z
    .object({
        email: zUsersPostInput.shape.email,
        /** Their first name in the workspaces picked. */
        first_name: zWorkspacesPostMemberInput.shape.first_name,
        instance_admin: z.boolean(),
        /** Their last name in the workspaces picked. */
        last_name: zWorkspacesPostMemberInput.shape.last_name,
        /** The workspaces to add them to (ids). */
        workspaces: z.array(z.string()),
    })
    .superRefine((values, ctx) => {
        // Names are needed only to join workspaces: reported as missing
        // values, the error map translates them.
        if (!values.workspaces.length) return;
        for (const field of ['first_name', 'last_name'] as const) {
            if (!values[field].trim()) {
                ctx.addIssue({
                    code: 'invalid_type',
                    expected: 'string',
                    input: undefined,
                    path: [field],
                });
            }
        }
    });

export type UserCreateFormValues = z.infer<typeof userCreateFormSchema>;

/** The values of the create form for a new user. */
export function userCreateFormValues(): UserCreateFormValues {
    return {
        email: '',
        first_name: '',
        instance_admin: false,
        last_name: '',
        workspaces: [],
    };
}

/** The create request for the create form values. */
export function toUserPostInput(values: UserCreateFormValues): UsersPostInput {
    return { email: values.email };
}

/** The names of a user, in the order the form shows them. */
const NAME_FIELDS = [
    'title',
    'first_name',
    'middle_name',
    'last_name',
    'nickname',
] as const;

/** A name of a user. */
export type NameField = (typeof NAME_FIELDS)[number];

const name = (field: NameField) =>
    zUsersPatchNamesByIdInput.shape[field].unwrap().unwrap();

/**
 * The edit form: the user's properties, and its names per scope (the
 * instance, slug '', then each workspace). The names are a list, not a
 * record keyed by slug: the instance slug is empty and a slug may hold
 * characters that a field path can't.
 */
export const userEditFormSchema = z.object({
    active: z.boolean(),
    instance_admin: z.boolean(),
    locale: zUsersPatchByIdInput.shape.locale.unwrap(),
    names: z.array(
        z.object({
            first_name: name('first_name'),
            last_name: name('last_name'),
            middle_name: name('middle_name'),
            nickname: name('nickname'),
            slug: z.string(),
            title: name('title'),
        }),
    ),
    password: z.string(),
});

export type UserEditFormValues = z.infer<typeof userEditFormSchema>;

type Locale = UserEditFormValues['locale'];

/** The scopes of a user's names: the instance (''), then its workspaces. */
export function nameSlugs(user: UsersUserDetailsOutput): string[] {
    return ['', ...Object.keys(user.workspaces)];
}

/** The edit form values of a user, or empty ones while it loads. */
export function userEditFormValues(
    user?: UsersUserDetailsOutput,
): UserEditFormValues {
    if (!user) {
        return {
            active: true,
            instance_admin: false,
            locale: 'en_US',
            names: [],
            password: '',
        };
    }
    return {
        active: user.active,
        instance_admin: user.instance_admin,
        locale: user.locale as Locale,
        names: nameSlugs(user).map((slug) => {
            const names = user.names[slug];
            return {
                first_name: names?.first_name ?? '',
                last_name: names?.last_name ?? '',
                middle_name: names?.middle_name ?? '',
                nickname: names?.nickname ?? '',
                slug,
                title: names?.title ?? '',
            };
        }),
        password: '',
    };
}

/**
 * The update request of the user's properties: only what changed, and the
 * password only when one was typed.
 */
export function toUserPatchInput(
    values: UserEditFormValues,
    user: UsersUserDetailsOutput,
): UsersPatchByIDInput {
    const patch: UsersPatchByIDInput = {};
    if (values.active !== user.active) {
        patch.active = values.active;
    }
    if (values.instance_admin !== user.instance_admin) {
        patch.instance_admin = values.instance_admin;
    }
    if (values.locale !== user.locale) {
        patch.locale = values.locale;
    }
    if (values.password) {
        patch.password = values.password;
    }
    return patch;
}

/** An update request of the user's names in a scope. */
export interface IUserNamesPatch {
    input: UsersPatchNamesByIDInput;
    slug: string;
}

/**
 * The update requests of the user's names: one per scope with a change,
 * holding only what changed, null to clear a name.
 */
export function toUserNamesPatchInputs(
    values: UserEditFormValues,
    user: UsersUserDetailsOutput,
    /** Which names each workspace uses (by slug): the others not sent. */
    namingOf: (slug: string) => IMemberNaming = () => DEFAULT_MEMBER_NAMING,
): IUserNamesPatch[] {
    const patches: IUserNamesPatch[] = [];
    for (const names of values.names) {
        const input: UsersPatchNamesByIDInput = {};
        for (const field of NAME_FIELDS) {
            if (names[field] !== (user.names[names.slug]?.[field] ?? '')) {
                input[field] = names[field] || null;
            }
        }
        const sent = withoutUnusedNames(input, namingOf(names.slug));
        if (Object.keys(sent).length > 0) {
            patches.push({ input: sent, slug: names.slug });
        }
    }
    return patches;
}
