import type {
    WorkspacesPatchIDInput,
    WorkspacesPostInput,
    WorkspacesWorkspaceOutput,
} from '@busypeople/server/client/api';
import { zWorkspacesPostInput } from '@busypeople/server/zod/zod.gen';

import { DateTime } from 'luxon';
import * as z from 'zod';

/** The storage select's value for "no storage". */
export const STORAGE_NONE = 'none';

/** The plan select's value for "no plan" (no limits). */
export const PLAN_NONE = 'none';

/** The language select's value for a new workspace when none is picked. */
export const LOCALE_DEFAULT = 'default';

/**
 * The language select's value for a workspace whose language isn't known:
 * some routes leave it out, and a newer server may have more of them.
 */
export const LOCALE_UNKNOWN = '';

const zLocale = zWorkspacesPostInput.shape.locale.unwrap();

/**
 * The workspace form: the API's rules. `plan` is a plan id, or
 * {@link PLAN_NONE} for none (no limits). `locale` is a language,
 * {@link LOCALE_DEFAULT} or {@link LOCALE_UNKNOWN}. `storage` is null to follow the default
 * (the instance default storage on creation, none on edit),
 * {@link STORAGE_NONE} for no storage, or a storage id.
 */
export const workspaceFormSchema = z
    .object({
        description: zWorkspacesPostInput.shape.description.unwrap(),
        locale: z.union([
            z.literal(LOCALE_DEFAULT),
            z.literal(LOCALE_UNKNOWN),
            zLocale,
        ]),
        name: zWorkspacesPostInput.shape.name,
        plan: z.union([
            z.literal(PLAN_NONE),
            zWorkspacesPostInput.shape.plan.unwrap().unwrap(),
        ]),
        slug: zWorkspacesPostInput.shape.slug.unwrap(),
        storage: z
            .union([
                z.literal(STORAGE_NONE),
                zWorkspacesPostInput.shape.storage.unwrap().unwrap(),
            ])
            .nullable(),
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
    });

export type WorkspaceFormValues = z.infer<typeof workspaceFormSchema>;

/** The form values of a workspace, or of a new one. */
export function workspaceFormValues(
    workspace?: WorkspacesWorkspaceOutput,
): WorkspaceFormValues {
    return {
        description: workspace?.description ?? '',
        locale: workspace
            ? (zLocale.safeParse(workspace.locale).data ?? LOCALE_UNKNOWN)
            : LOCALE_DEFAULT,
        name: workspace?.name ?? '',
        plan: workspace?.plan ?? PLAN_NONE,
        slug: workspace?.slug ?? '',
        storage: null,
    };
}

/**
 * The workspace a route returned, with the language already known when that
 * route leaves it out (reading one, restoring one).
 */
export function keepLocale(
    workspace: WorkspacesWorkspaceOutput,
    known: Pick<WorkspacesWorkspaceOutput, 'locale'>,
): WorkspacesWorkspaceOutput {
    return workspace.locale || !known.locale
        ? workspace
        : { ...workspace, locale: known.locale };
}

/**
 * The create request for the form values. An empty slug or description is
 * left out (the server generates the slug from the name), and so is a
 * language that wasn't picked (the server has its default). `defaultStorage`
 * is the instance default storage, used when the storage wasn't picked.
 * "None" over a default sends `no_storage`; without a default nothing is
 * sent, and the server gives the workspace the first default set later.
 */
export function toWorkspacePostInput(
    values: WorkspaceFormValues,
    defaultStorage?: string,
): WorkspacesPostInput {
    const storage = values.storage ?? defaultStorage ?? STORAGE_NONE;
    const input: WorkspacesPostInput = { name: values.name };
    if (values.slug) {
        input.slug = values.slug;
    }
    if (values.description) {
        input.description = values.description;
    }
    if (values.locale !== LOCALE_DEFAULT && values.locale !== LOCALE_UNKNOWN) {
        input.locale = values.locale;
    }
    if (values.plan !== PLAN_NONE) {
        input.plan = values.plan;
    }
    if (storage !== STORAGE_NONE) {
        input.storage = storage;
    } else if (defaultStorage) {
        input.no_storage = true;
    }
    return input;
}

/**
 * The update request for the form values: only what changed. Removing the
 * plan sends `remove_plan`. A storage is sent only when the workspace has
 * none yet and one was picked: it can't change once set.
 */
export function toWorkspacePatchInput(
    values: WorkspaceFormValues,
    workspace: WorkspacesWorkspaceOutput,
): WorkspacesPatchIDInput {
    const patch: WorkspacesPatchIDInput = {};
    if (values.name !== workspace.name) {
        patch.name = values.name;
    }
    if (values.slug !== workspace.slug) {
        patch.slug = values.slug;
    }
    if (values.description !== workspace.description) {
        patch.description = values.description;
    }
    if (
        values.locale !== LOCALE_DEFAULT &&
        values.locale !== LOCALE_UNKNOWN &&
        values.locale !== workspace.locale
    ) {
        patch.locale = values.locale;
    }
    if (values.plan === PLAN_NONE) {
        if (workspace.plan) patch.remove_plan = true;
    } else if (values.plan !== workspace.plan) {
        patch.plan = values.plan;
    }
    if (isAssigningStorage(values, workspace)) {
        patch.storage = values.storage;
    }
    return patch;
}

/**
 * Whether saving the form assigns a storage to a workspace that has none:
 * a permanent change, confirmed first.
 */
export function isAssigningStorage(
    values: Pick<WorkspaceFormValues, 'storage'>,
    workspace: WorkspacesWorkspaceOutput,
): boolean {
    return (
        !workspace.storage &&
        values.storage !== null &&
        values.storage !== STORAGE_NONE
    );
}

/** The instance setting holding how many days a deleted workspace is kept. */
export const PURGE_DAYS_SETTING = 'workspaces.purge_days';

/** The server's default for {@link PURGE_DAYS_SETTING}. */
export const DEFAULT_PURGE_DAYS = 30;

/** The setting's value as a number of days; its default when unreadable. */
export function parsePurgeDays(value?: null | string): number {
    const days = Number(value);
    return Number.isInteger(days) && days > 0 ? days : DEFAULT_PURGE_DAYS;
}

/**
 * When a deleted workspace is purged: `purgeDays` after its deletion (the
 * server purges it within the hour after). Null for a workspace in use.
 */
export function purgeDate(
    workspace: Pick<WorkspacesWorkspaceOutput, 'deleted_at'>,
    purgeDays: number,
): DateTime | null {
    if (!workspace.deleted_at) return null;
    const deleted = DateTime.fromISO(workspace.deleted_at);
    return deleted.isValid ? deleted.plus({ days: purgeDays }) : null;
}

/** Which workspaces the list shows. */
export type WorkspaceFilter = 'all' | 'deleted' | 'in-use';

/**
 * The delete confirmation: the workspace's slug, typed again. `message`
 * says it doesn't match.
 */
export function deleteConfirmSchema(slug: string, message: string) {
    return z.object({
        slug: z.string().refine((v) => v.trim() === slug, { message }),
    });
}

export type DeleteConfirmValues = z.infer<
    ReturnType<typeof deleteConfirmSchema>
>;
