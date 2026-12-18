import {
    MASK,
    maskStorages,
    parseStorages,
    revealStorages,
    serializeStorages,
} from '@busypeople/app/pages/admin/storages/config-file';
import type { StoragesStorageOutput } from '@busypeople/server/client/api';

import { describe, it } from 'vitest';

const LOCAL = '0d4b8a43-7a51-4b8e-9d0c-1f0e6a1f2b3c';
const S3 = '5e2f1c9a-3b7d-4c8e-a1f0-9b8c7d6e5f4a';

const storages: StoragesStorageOutput[] = [
    {
        created_at: '2026-11-01T00:00:00Z',
        id: LOCAL,
        is_default: false,
        name: 'disk',
        settings: JSON.stringify({ file_mode: 0o644, root_path: '/data' }),
        type: 'local',
        updated_at: '2026-11-01T00:00:00Z',
        used_bytes: 0,
    },
    {
        created_at: '2026-11-01T00:00:00Z',
        id: S3,
        is_default: true,
        name: 'minio',
        settings: JSON.stringify({
            access_key: 'AK',
            bucket: 'files',
            endpoint: 'https://s3.example.com',
            region: 'eu',
            secret_key: '',
            use_path_style: true,
        }),
        type: 's3',
        updated_at: '2026-11-01T00:00:00Z',
        used_bytes: 0,
    },
];

const file = serializeStorages(storages, ['Storages']);

describe.concurrent('@busypeople/app/pages/admin/storages/config-file', () => {
    it.concurrent(
        'writes a table per storage, the default first',
        ({ expect }) => {
            expect(file).toBe(
                [
                    '# Storages',
                    '',
                    '[[storage]]',
                    `id = "${S3}"`,
                    'name = "minio"',
                    'type = "s3"',
                    'default = true',
                    'bucket = "files"',
                    'region = "eu"',
                    'endpoint = "https://s3.example.com"',
                    'access_key = "AK"',
                    `secret_key = "${MASK}"`,
                    'use_path_style = true',
                    '',
                    '[[storage]]',
                    `id = "${LOCAL}"`,
                    'name = "disk"',
                    'type = "local"',
                    'default = false',
                    'root_path = "/data"',
                    'file_mode = "644"',
                    '',
                ].join('\n'),
            );
        },
    );

    it.concurrent('reads back without changes', ({ expect }) => {
        const { entries, ...rest } = parseStorages(file, storages, null);
        expect(rest).toEqual({
            changes: [],
            creates: [],
            problems: [],
            updates: [],
        });
        // Every storage, to test.
        expect(entries.map((e) => e.name)).toEqual(['minio', 'disk']);
    });

    it.concurrent(
        'reads a rename, a local path and a new default',
        ({ expect }) => {
            const text = file
                .replace('name = "disk"', 'name = "local disk"')
                .replace('root_path = "/data"', 'root_path = "/srv/files"')
                .replace('default = false', 'default = true')
                .replace(
                    'type = "s3"\ndefault = true',
                    'type = "s3"\ndefault = false',
                );
            const { changes, problems, updates } = parseStorages(
                text,
                storages,
                null,
            );
            // The current default can't be unset by hand: another one is made so.
            expect(problems.map((p) => p.kind)).toEqual(['undefault']);
            expect(changes.map((c) => `${c.name}.${c.field}`)).toEqual([
                'disk.name',
                'disk.default',
                'disk.root_path',
            ]);
            expect(updates[0]?.makeDefault).toBe(true);
            expect(updates[0]?.values.local.root_path).toBe('/srv/files');
        },
    );

    it.concurrent(
        'needs the secret key to change S3 settings',
        ({ expect }) => {
            const text = file.replace('bucket = "files"', 'bucket = "other"');
            expect(
                parseStorages(text, storages, null).problems.map((p) => p.kind),
            ).toEqual(['secret-needed']);
            // Known (revealed): sent with the settings.
            const secrets = new Map([[S3, 'shh']]);
            const revealed = revealStorages(text, secrets);
            const { problems, updates } = parseStorages(
                revealed,
                storages,
                secrets,
            );
            expect(problems).toEqual([]);
            expect(updates[0]?.values.s3).toMatchObject({
                bucket: 'other',
                secret_key: 'shh',
            });
        },
    );

    it.concurrent('reports bad lines, fields and storages', ({ expect }) => {
        const text = [
            'name = "before any table"',
            '[[storage]]',
            'name = "no id"',
            '[[storage]]',
            'id = "nope"',
            '[[storage]]',
            `id = "${LOCAL}"`,
            'type = "s3"',
            '[[storage]]',
            `id = "${S3}"`,
            'colour = "blue"',
            'not a line',
        ].join('\n');
        expect(
            parseStorages(text, storages, null).problems.map((p) => [
                p.line,
                p.kind,
            ]),
        ).toEqual([
            [1, 'outside'],
            // No id: a new one, its type needed.
            [2, 'type-needed'],
            [5, 'unknown-storage'],
            [8, 'type'],
            [11, 'unknown-field'],
            [12, 'syntax'],
        ]);
    });

    it.concurrent('writes out and masks the secret keys', ({ expect }) => {
        const secrets = new Map([[S3, 'p$ss']]);
        const revealed = revealStorages(file, secrets);
        expect(revealed).toContain('secret_key = "p$ss"');
        expect(maskStorages(revealed, secrets)).toBe(file);
    });

    it.concurrent(
        'creates a storage from a table without an id',
        ({ expect }) => {
            const text = [
                file,
                '[[storage]]',
                'name = "archive"',
                'type = "s3"',
                'bucket = "old"',
                'endpoint = "https://s3.example.com"',
                'access_key = "AK2"',
                'secret_key = "shh"',
                '',
                '[[storage]]',
                'name = "cold"',
                'type = "s3"',
                'bucket = "cold"',
                `secret_key = "${MASK}"`,
            ].join('\n');
            const { changes, creates, problems } = parseStorages(
                text,
                storages,
                null,
            );
            expect(creates).toHaveLength(1);
            expect(creates[0]?.values).toMatchObject({
                name: 'archive',
                s3: { bucket: 'old', secret_key: 'shh' },
                type: 's3',
            });
            expect(changes.map((c) => [c.name, c.field, c.value])).toEqual([
                ['archive', 'new', 's3'],
            ]);
            // A new S3 storage needs its secret key typed out.
            expect(problems.map((p) => p.kind)).toEqual(['secret-needed']);
        },
    );
});

const AZBLOB = '8c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e5f';

const azblobStorages: StoragesStorageOutput[] = [
    {
        created_at: '2026-12-01T00:00:00Z',
        id: AZBLOB,
        is_default: true,
        name: 'azure',
        // As listed: the account key redacted.
        settings: JSON.stringify({
            account_url: 'https://acme.blob.core.windows.net/',
            container: 'files',
        }),
        type: 'azblob',
        updated_at: '2026-12-01T00:00:00Z',
        used_bytes: 0,
    },
];

const azblobFile = serializeStorages(azblobStorages, ['Storages']);

describe.concurrent(
    '@busypeople/app/pages/admin/storages/config-file (azblob)',
    () => {
        it.concurrent('writes the account key masked', ({ expect }) => {
            expect(azblobFile).toBe(
                [
                    '# Storages',
                    '',
                    '[[storage]]',
                    `id = "${AZBLOB}"`,
                    'name = "azure"',
                    'type = "azblob"',
                    'default = true',
                    'account_url = "https://acme.blob.core.windows.net/"',
                    'container = "files"',
                    `account_key = "${MASK}"`,
                    '',
                ].join('\n'),
            );
            const { entries, ...rest } = parseStorages(
                azblobFile,
                azblobStorages,
                null,
            );
            expect(rest.problems).toEqual([]);
            expect(rest.changes).toEqual([]);
            expect(entries.map((e) => e.values.type)).toEqual(['azblob']);
        });

        it.concurrent(
            'needs the key known to change the settings',
            ({ expect }) => {
                const text = azblobFile.replace(
                    'container = "files"',
                    'container = "other"',
                );
                // Unknown: it may have one, which the settings sent would drop.
                expect(
                    parseStorages(text, azblobStorages, null).problems.map(
                        (p) => p.kind,
                    ),
                ).toEqual(['account-key-unknown']);

                // Revealed, it has none: sent without one.
                const none = new Map([[AZBLOB, '']]);
                const withoutKey = parseStorages(
                    revealStorages(text, none),
                    azblobStorages,
                    none,
                );
                expect(withoutKey.problems).toEqual([]);
                expect(withoutKey.updates[0]?.values.azblob).toEqual({
                    account_key: '',
                    account_url: 'https://acme.blob.core.windows.net/',
                    container: 'other',
                });

                // Revealed, it has one: kept.
                const some = new Map([[AZBLOB, 'k3y']]);
                const withKey = parseStorages(
                    revealStorages(text, some),
                    azblobStorages,
                    some,
                );
                expect(withKey.problems).toEqual([]);
                expect(withKey.updates[0]?.values.azblob.account_key).toBe(
                    'k3y',
                );

                // Typed out, without revealing: taken as is.
                const typed = parseStorages(
                    text.replace(`account_key = "${MASK}"`, 'account_key = ""'),
                    azblobStorages,
                    null,
                );
                expect(typed.problems).toEqual([]);
                expect(typed.updates).toHaveLength(1);
            },
        );

        it.concurrent(
            'writes out and masks an empty account key',
            ({ expect }) => {
                const secrets = new Map([[AZBLOB, '']]);
                const revealed = revealStorages(azblobFile, secrets);
                expect(revealed).toContain('account_key = ""');
                expect(maskStorages(revealed, secrets)).toBe(azblobFile);
            },
        );

        it.concurrent('creates one without an account key', ({ expect }) => {
            const text = [
                azblobFile,
                '[[storage]]',
                'name = "archive"',
                'type = "azblob"',
                'account_url = "https://archive.blob.core.windows.net/"',
                'container = "old"',
            ].join('\n');
            const { creates, problems } = parseStorages(
                text,
                azblobStorages,
                null,
            );
            expect(problems).toEqual([]);
            expect(creates[0]?.values).toMatchObject({
                azblob: {
                    account_key: '',
                    account_url: 'https://archive.blob.core.windows.net/',
                    container: 'old',
                },
                name: 'archive',
                type: 'azblob',
            });
        });
    },
);
