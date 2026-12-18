import {
    decodeSettings,
    encodeSettings,
} from '@busypeople/app/pages/admin/storages/settings-codec';
import { getServiceError } from '@busypeople/lib/error/service.error';
import type {
    StoragesPatchInput,
    StoragesPostAzureBlobInput,
    StoragesPostAzureBlobInputSettings,
    StoragesPostLocalInput,
    StoragesPostLocalInputSettings,
    StoragesPostS3Input,
    StoragesPostS3InputSettings,
    StoragesApi,
    StoragesPostValidateInput,
    StoragesStorageOutput,
} from '@busypeople/server/client/api';
import {
    zStoragesPostAzureBlobInput,
    zStoragesPostLocalInput,
    zStoragesPostS3Input,
    zStoragesPostValidateInput,
} from '@busypeople/server/zod/zod.gen';

import * as z from 'zod';

/** A storage driver type. */
export type StorageType = z.infer<typeof zStoragesPostValidateInput.shape.type>;

/** The default file mode of a local storage: 644. */
const DEFAULT_FILE_MODE = 0o644;

/**
 * The local settings: the API's, with the file mode as the octal text the
 * form shows (644), converted to a number in the request.
 */
const localSettingsSchema = zStoragesPostLocalInput.shape.settings.extend({
    file_mode: z
        .string()
        .min(1)
        .regex(/^[0-7]{1,4}$/),
});

/** The S3 settings: the API's, with the region always a string. */
const s3SettingsSchema = zStoragesPostS3Input.shape.settings.extend({
    region: z.string(),
});

/**
 * The Azure Blob settings: the API's, with the account and the container
 * required, and the account key (Azurite only) always a string, empty when
 * there's none.
 */
const azblobSettingsSchema = zStoragesPostAzureBlobInput.shape.settings.extend({
    account_key: z.string(),
    account_url: z.string().min(1),
    container: z.string().min(1),
});

const settingsSchemas = {
    azblob: azblobSettingsSchema,
    local: localSettingsSchema,
    s3: s3SettingsSchema,
} as const;

/**
 * The storage form: the type, the name and the settings of each type. Only
 * the settings of the selected type are validated.
 */
export const storageFormSchema = z
    .object({
        azblob: z.object({
            account_key: z.string(),
            account_url: z.string(),
            container: z.string(),
        }),
        local: z.object({ file_mode: z.string(), root_path: z.string() }),
        name: zStoragesPostLocalInput.shape.name,
        s3: z.object({
            access_key: z.string(),
            bucket: z.string(),
            endpoint: z.string(),
            region: z.string(),
            secret_key: z.string(),
            use_path_style: z.boolean(),
        }),
        type: zStoragesPostValidateInput.shape.type.nullable(),
    })
    .superRefine((values, ctx) => {
        if (values.type === null) {
            // Reported as a missing value: the error map translates it.
            ctx.addIssue({
                code: 'invalid_type',
                expected: 'string',
                input: undefined,
                path: ['type'],
            });
            return;
        }
        const result = settingsSchemas[values.type].safeParse(
            values[values.type],
        );
        for (const issue of result.error?.issues ?? []) {
            ctx.addIssue({
                code: 'custom',
                message: issue.message,
                path: [values.type, ...issue.path],
            });
        }
    });

export type StorageFormValues = z.infer<typeof storageFormSchema>;

/** The settings of a storage type, as the API takes them. */
export type StorageSettings =
    | StoragesPostAzureBlobInputSettings
    | StoragesPostLocalInputSettings
    | StoragesPostS3InputSettings;

/** Whether a storage output's type is one this form knows. */
export const isStorageType = (type: string): type is StorageType =>
    type === 'azblob' || type === 'local' || type === 's3';

/**
 * The form values of a storage, or of a new one (no type selected). The
 * server redacts the S3 secret key and the Azure Blob account key: they
 * start empty, unless the storage was read with its secrets revealed.
 */
export function storageFormValues(
    storage?: StoragesStorageOutput,
): StorageFormValues {
    const decoded =
        decodeSettings<Record<string, unknown>>(storage?.settings) ?? {};
    const text = (key: string): string =>
        typeof decoded[key] === 'string' ? decoded[key] : '';
    const isAzblob = storage?.type === 'azblob';
    const isLocal = storage?.type === 'local';
    const isS3 = storage?.type === 's3';
    const fileMode =
        isLocal && typeof decoded.file_mode === 'number'
            ? decoded.file_mode
            : DEFAULT_FILE_MODE;
    return {
        azblob: {
            account_key: isAzblob ? text('account_key') : '',
            account_url: isAzblob ? text('account_url') : '',
            container: isAzblob ? text('container') : '',
        },
        local: {
            file_mode: fileMode.toString(8).padStart(3, '0'),
            root_path: isLocal ? text('root_path') : '',
        },
        name: storage?.name ?? '',
        s3: {
            access_key: isS3 ? text('access_key') : '',
            bucket: isS3 ? text('bucket') : '',
            endpoint: isS3 ? text('endpoint') : '',
            region: isS3 ? text('region') : '',
            secret_key: '',
            use_path_style: isS3 && Boolean(decoded.use_path_style),
        },
        type: storage && isStorageType(storage.type) ? storage.type : null,
    };
}

/** The settings of the selected type, as the API takes them. */
function toStorageSettings(values: StorageFormValues): StorageSettings | null {
    switch (values.type) {
        case 'local':
            return {
                file_mode: parseInt(values.local.file_mode, 8),
                root_path: values.local.root_path,
            };
        case 's3':
            return { ...values.s3 };
        case 'azblob': {
            // No key: the server signs in with its own identity.
            const { account_key: key, ...rest } = values.azblob;
            return key ? { ...rest, account_key: key } : rest;
        }
        default:
            return null;
    }
}

/** The validation ("test settings") request for the form values. */
export function toStorageValidateInput(
    values: StorageFormValues & { type: StorageType },
): StoragesPostValidateInput {
    return {
        settings: encodeSettings(toStorageSettings(values)),
        type: values.type,
    };
}

/** The create request for the form values, with the endpoint to call. */
export type StoragePostRequest =
    | { input: StoragesPostAzureBlobInput; type: 'azblob' }
    | { input: StoragesPostLocalInput; type: 'local' }
    | { input: StoragesPostS3Input; type: 's3' };

/** The create request for the form values. */
export function toStoragePostInput(
    values: StorageFormValues & { type: StorageType },
): StoragePostRequest {
    if (values.type === 'local') {
        return {
            input: {
                name: values.name,
                settings: toStorageSettings(
                    values,
                ) as StoragesPostLocalInputSettings,
            },
            type: 'local',
        };
    }
    if (values.type === 'azblob') {
        return {
            input: {
                name: values.name,
                settings: toStorageSettings(
                    values,
                ) as StoragesPostAzureBlobInputSettings,
            },
            type: 'azblob',
        };
    }
    return {
        input: {
            name: values.name,
            settings: toStorageSettings(values) as StoragesPostS3InputSettings,
        },
        type: 's3',
    };
}

/** Creates the storage of a create request, through its type's endpoint. */
export async function postStorage(
    api: StoragesApi,
    request: StoragePostRequest,
): Promise<StoragesStorageOutput> {
    switch (request.type) {
        case 'azblob':
            return (await api.storagesAzblobPost(request.input)).data;
        case 'local':
            return (await api.storagesLocalPost(request.input)).data;
        case 's3':
            return (await api.storagesS3Post(request.input)).data;
    }
}

/** Whether the settings of the form values differ from the initial ones. */
export function storageSettingsChanged(
    values: StorageFormValues,
    initial: StorageFormValues,
): boolean {
    return (
        JSON.stringify(toStorageSettings(values)) !==
        JSON.stringify(toStorageSettings(initial))
    );
}

/**
 * The update request for the form values: only what changed. Unchanged
 * settings are not sent, so a name-only edit doesn't re-validate them.
 */
export function toStoragePatchInput(
    values: StorageFormValues,
    initial: StorageFormValues,
): StoragesPatchInput {
    const patch: StoragesPatchInput = {};
    if (values.name !== initial.name) {
        patch.name = values.name;
    }
    if (storageSettingsChanged(values, initial)) {
        patch.settings = encodeSettings(toStorageSettings(values));
    }
    return patch;
}

/**
 * The server's message for a failed storage request, or `null` when the
 * error isn't from the server. The details come first: for invalid
 * settings, they hold the driver's message (for example, that an
 * `http://` account URL needs an account key), the message only a generic
 * "Request parameters are invalid".
 *
 * @param err - The caught error.
 */
export function storageErrorMessage(err: unknown): string | null {
    const error = getServiceError(err);
    if (!error) return null;
    return error.details?.length ? error.details.join('\n') : error.message;
}
