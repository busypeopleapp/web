import {
    storageErrorMessage,
    storageFormSchema,
    storageFormValues,
    storageSettingsChanged,
    toStoragePatchInput,
    toStoragePostInput,
    toStorageValidateInput,
} from '@busypeople/app/pages/admin/storages/schema';
import type { StoragesStorageOutput } from '@busypeople/server/client/api';

import { describe, it } from 'vitest';

const localStorage = {
    id: 's1',
    is_default: false,
    name: 'Disk',
    settings: JSON.stringify({ file_mode: 0o600, root_path: '/data' }),
    type: 'local',
} as StoragesStorageOutput;

const s3Storage = {
    id: 's2',
    is_default: true,
    name: 'Bucket',
    settings: JSON.stringify({
        access_key: 'AK',
        bucket: 'files',
        endpoint: 'https://s3.example.com',
        region: 'eu-west-1',
        secret_key: '',
        use_path_style: true,
    }),
    type: 's3',
} as StoragesStorageOutput;

describe.concurrent('@busypeople/app/pages/admin/storages/schema', () => {
    it.concurrent('starts a new storage without a type', ({ expect }) => {
        const values = storageFormValues();
        expect(values.type).toBeNull();
        expect(values.name).toBe('');
        expect(values.local.file_mode).toBe('644');
        expect(values.s3.use_path_style).toBe(false);
    });

    it.concurrent('decodes the settings of a storage', ({ expect }) => {
        const local = storageFormValues(localStorage);
        expect(local.type).toBe('local');
        expect(local.local).toEqual({ file_mode: '600', root_path: '/data' });

        const s3 = storageFormValues(s3Storage);
        expect(s3.type).toBe('s3');
        expect(s3.s3).toEqual({
            access_key: 'AK',
            bucket: 'files',
            endpoint: 'https://s3.example.com',
            region: 'eu-west-1',
            secret_key: '',
            use_path_style: true,
        });
    });

    it.concurrent('requires a type and a name', ({ expect }) => {
        const result = storageFormSchema.safeParse(storageFormValues());
        expect(result.success).toBe(false);
        expect(result.error?.issues.map((i) => i.path)).toEqual([
            ['name'],
            ['type'],
        ]);

        const noType = storageFormSchema.safeParse({
            ...storageFormValues(),
            name: 'A',
        });
        expect(noType.error?.issues.map((i) => i.path)).toEqual([['type']]);
    });

    it.concurrent(
        'validates only the settings of the selected type',
        ({ expect }) => {
            const values = storageFormValues(s3Storage);
            values.local.file_mode = 'nope';
            expect(storageFormSchema.safeParse(values).success).toBe(true);

            const local = storageFormValues(localStorage);
            local.local.file_mode = '9';
            const result = storageFormSchema.safeParse(local);
            expect(result.success).toBe(false);
            expect(result.error?.issues[0]?.path).toEqual([
                'local',
                'file_mode',
            ]);

            local.local.file_mode = '';
            expect(storageFormSchema.safeParse(local).success).toBe(false);
        },
    );

    it.concurrent('builds the create requests', ({ expect }) => {
        const local = storageFormValues(localStorage);
        expect(toStoragePostInput({ ...local, type: 'local' })).toEqual({
            input: {
                name: 'Disk',
                settings: { file_mode: 0o600, root_path: '/data' },
            },
            type: 'local',
        });

        const s3 = storageFormValues(s3Storage);
        s3.s3.secret_key = 'SK';
        expect(toStoragePostInput({ ...s3, type: 's3' })).toEqual({
            input: {
                name: 'Bucket',
                settings: { ...s3.s3 },
            },
            type: 's3',
        });
    });

    it.concurrent('builds the validation request', ({ expect }) => {
        const local = storageFormValues(localStorage);
        expect(toStorageValidateInput({ ...local, type: 'local' })).toEqual({
            settings: JSON.stringify({ file_mode: 0o600, root_path: '/data' }),
            type: 'local',
        });
    });

    it.concurrent('sends only what changed when updating', ({ expect }) => {
        const initial = storageFormValues(s3Storage);
        const values = storageFormValues(s3Storage);
        expect(storageSettingsChanged(values, initial)).toBe(false);
        expect(toStoragePatchInput(values, initial)).toEqual({});

        values.name = 'Renamed';
        // Settings of the other type don't count.
        values.local.root_path = '/elsewhere';
        expect(toStoragePatchInput(values, initial)).toEqual({
            name: 'Renamed',
        });

        values.s3.secret_key = 'SK';
        expect(storageSettingsChanged(values, initial)).toBe(true);
        expect(toStoragePatchInput(values, initial)).toEqual({
            name: 'Renamed',
            settings: JSON.stringify({ ...values.s3 }),
        });
    });
});

const azblobStorage = {
    id: 'azblob',
    is_default: false,
    name: 'Azure',
    // Read with its secrets.
    settings: JSON.stringify({
        account_key: 'k3y',
        account_url: 'http://127.0.0.1:10000/devstoreaccount1',
        container: 'files',
    }),
    type: 'azblob',
} as StoragesStorageOutput;

describe.concurrent(
    '@busypeople/app/pages/admin/storages/schema (azblob)',
    () => {
        it.concurrent(
            'decodes its settings, the key when revealed',
            ({ expect }) => {
                const values = storageFormValues(azblobStorage);
                expect(values.type).toBe('azblob');
                expect(values.azblob).toEqual({
                    account_key: 'k3y',
                    account_url: 'http://127.0.0.1:10000/devstoreaccount1',
                    container: 'files',
                });
                expect(storageFormValues().azblob).toEqual({
                    account_key: '',
                    account_url: '',
                    container: '',
                });
            },
        );

        it.concurrent(
            'requires the account URL and the container',
            ({ expect }) => {
                const values = {
                    ...storageFormValues(),
                    name: 'Azure',
                    type: 'azblob' as const,
                };
                const result = storageFormSchema.safeParse(values);
                expect(result.error?.issues.map((i) => i.path)).toEqual([
                    ['azblob', 'account_url'],
                    ['azblob', 'container'],
                ]);
                // The key is optional.
                values.azblob = {
                    account_key: '',
                    account_url: 'https://acme.blob.core.windows.net/',
                    container: 'files',
                };
                expect(storageFormSchema.safeParse(values).success).toBe(true);
            },
        );

        it.concurrent('sends the key only when there is one', ({ expect }) => {
            const values = storageFormValues(azblobStorage);
            expect(toStoragePostInput({ ...values, type: 'azblob' })).toEqual({
                input: { name: 'Azure', settings: values.azblob },
                type: 'azblob',
            });

            values.azblob.account_key = '';
            expect(
                toStorageValidateInput({ ...values, type: 'azblob' }),
            ).toEqual({
                settings: JSON.stringify({
                    account_url: 'http://127.0.0.1:10000/devstoreaccount1',
                    container: 'files',
                }),
                type: 'azblob',
            });
        });

        it.concurrent(
            'sends the whole settings, key included, when they change',
            ({ expect }) => {
                const initial = storageFormValues(azblobStorage);
                const values = storageFormValues(azblobStorage);
                values.azblob.container = 'other';
                const { settings } = toStoragePatchInput(values, initial);
                expect(JSON.parse(String(settings))).toEqual({
                    account_key: 'k3y',
                    account_url: 'http://127.0.0.1:10000/devstoreaccount1',
                    container: 'other',
                });
            },
        );
    },
);

describe.concurrent(
    '@busypeople/app/pages/admin/storages/schema (storageErrorMessage)',
    () => {
        const serviceError = (details?: string[]) => ({
            response: {
                data: {
                    details,
                    message: 'Request parameters are invalid',
                    type: 'InvalidRequest',
                },
            },
        });

        it.concurrent('prefers the driver’s details', ({ expect }) => {
            expect(
                storageErrorMessage(
                    serviceError([
                        'account_url must be https without account_key',
                    ]),
                ),
            ).toBe('account_url must be https without account_key');
        });

        it.concurrent(
            'falls back on the message, then on nothing',
            ({ expect }) => {
                expect(storageErrorMessage(serviceError())).toBe(
                    'Request parameters are invalid',
                );
                expect(storageErrorMessage(serviceError([]))).toBe(
                    'Request parameters are invalid',
                );
                expect(storageErrorMessage(new Error('network'))).toBeNull();
            },
        );
    },
);
