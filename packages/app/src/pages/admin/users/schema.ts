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
} from '@busypeople/server/zod/zod.gen';

import * as z from 'zod';

const input = zUsersPostInput.shape;

/**
 * The create form: the user's email, their names, whether to make them an
 * administrator, and the workspaces they join (at least one: they are
 * invited to the first).
 */
export const userCreateFormSchema = z.object({
    email: input.email,
    first_name: input.first_name.trim().min(1),
    instance_admin: z.boolean(),
    last_name: input.last_name.trim().min(1),
    /** The workspaces they join (ids), in the order picked. */
    workspaces: input.workspaces,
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
    return {
        email: values.email,
        first_name: values.first_name,
        instance_admin: values.instance_admin,
        last_name: values.last_name,
        workspaces: values.workspaces,
    };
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
 * instance, then each workspace). The names are a list, not a record: the
 * instance's key is empty, which a field path can't hold.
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
            title: name('title'),
            /** The workspace's id; '' for the instance. */
            workspace: z.string(),
        }),
    ),
    password: z.string(),
});

export type UserEditFormValues = z.infer<typeof userEditFormSchema>;

type Locale = UserEditFormValues['locale'];

/** The scopes of a user's names: the instance (''), then their workspaces' ids. */
export function nameScopes(user: UsersUserDetailsOutput): string[] {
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
        names: nameScopes(user).map((workspace) => {
            const names = user.names[workspace];
            return {
                first_name: names?.first_name ?? '',
                last_name: names?.last_name ?? '',
                middle_name: names?.middle_name ?? '',
                nickname: names?.nickname ?? '',
                title: names?.title ?? '',
                workspace,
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
    /** The workspace's id; '' for the instance. */
    workspace: string;
}

/**
 * The update requests of the user's names: one per scope with a change,
 * holding only what changed, an empty text to clear a name (the server
 * reads null as no change).
 */
export function toUserNamesPatchInputs(
    values: UserEditFormValues,
    user: UsersUserDetailsOutput,
    /** Which names each workspace uses (by id): the others not sent. */
    namingOf: (workspace: string) => IMemberNaming = () =>
        DEFAULT_MEMBER_NAMING,
): IUserNamesPatch[] {
    const patches: IUserNamesPatch[] = [];
    for (const names of values.names) {
        const input: UsersPatchNamesByIDInput = {};
        for (const field of NAME_FIELDS) {
            if (names[field] !== (user.names[names.workspace]?.[field] ?? '')) {
                input[field] = names[field];
            }
        }
        const sent = withoutUnusedNames(input, namingOf(names.workspace));
        if (Object.keys(sent).length > 0) {
            patches.push({ input: sent, workspace: names.workspace });
        }
    }
    return patches;
}
