import { useMemo } from 'react';

import {
    type IStorageProblem,
    MASK,
    maskStorages,
    parseStorages,
    revealStorages,
    serializeStorages,
    type StorageSecrets,
} from '@busypeople/app/pages/admin/storages/config-file';
import {
    postStorage,
    storageSettingsChanged,
    toStoragePatchInput,
    toStoragePostInput,
    toStorageValidateInput,
    storageErrorMessage,
} from '@busypeople/app/pages/admin/storages/schema';
import { decodeSettings } from '@busypeople/app/pages/admin/storages/settings-codec';
import { StorageTestTool } from '@busypeople/app/pages/admin/storages/test-tool';
import { describeError } from '@busypeople/lib/error/describe';
import type { StoragesStorageOutput } from '@busypeople/server/client/api';
import { ConfigEditor } from '@busypeople/ui/components/config-editor';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import {
    type IConfigEditorCheck,
    type IConfigEditorFailure,
    RevealError,
} from '@busypeople/ui/lib/config-editor';
import { cn } from '@busypeople/ui/lib/utils';

/** The file's name, shown and downloaded as. */
const FILE_NAME = 'busypeople-storages.toml';

interface ICodeViewProps {
    /** Storages changed: read them again. */
    onApplied: () => void;
    storages: StoragesStorageOutput[];
}

/**
 * The storages as a configuration file to edit at once: names, settings
 * (tested before they're saved) and the default; their secret keys
 * written out on demand.
 */
export function StoragesCodeView({ onApplied, storages }: ICodeViewProps) {
    const { __ } = useI18N();
    const { storages: api } = useAPI();
    const { getLogger } = useLogger();

    const file = useMemo(
        () =>
            serializeStorages(storages, [
                __('BusyPeople storages.'),
                __(
                    'With an id, a table changes that storage; without, it creates one. Delete storages from the list.',
                ),
                __('Secret keys show as %s: leave them so to keep them.', MASK),
            ]),
        [__, storages],
    );

    const problemText = (p: IStorageProblem) => {
        const key = p.key ?? '';
        switch (p.kind) {
            case 'syntax':
                return __('Not a “key = value” line.');
            case 'outside':
                return __('%s is outside any [[storage]] table.', key);
            case 'type-needed':
                return __(
                    'A new storage needs a type: "local", "s3" or "azblob".',
                );
            case 'unknown-storage':
                return __('No storage has the id %s.', key);
            case 'duplicate-field':
            case 'duplicate-storage':
                return __('%s is already set above.', key);
            case 'unknown-field':
                return __('No such field for this storage: %s.', key);
            case 'type':
                return __('The type of %s can’t change.', key);
            case 'undefault':
                return __(
                    'Make another storage the default instead of unsetting %s.',
                    key,
                );
            case 'two-defaults':
                return __('Only one storage can be the default.');
            case 'account-key-unknown':
                return __(
                    'Include the secrets, or type the account key (empty for none), to change the settings of %s.',
                    key,
                );
            case 'secret-needed':
                return key
                    ? __('Type the secret key of %s to set its settings.', key)
                    : __('Type the secret key of the new storage.');
            default:
                return p.detail
                    ? `${key}: ${p.detail}`
                    : __('%s: wrong kind of value.', key);
        }
    };

    const check = (
        text: string,
        secrets: null | StorageSecrets,
    ): IConfigEditorCheck => {
        const { changes, problems } = parseStorages(text, storages, secrets);
        return {
            changes: changes.map((c) => ({
                // A new one: nothing before.
                before: c.field === 'new' ? '—' : c.before,
                key: `${c.id}.${c.field}`,
                label:
                    c.field === 'new'
                        ? __('%s (new storage)', c.name || '?')
                        : `${c.name}.${c.field}`,
                line: c.line,
                value: c.value,
            })),
            problems: problems.map((p) => ({
                line: p.line,
                message: problemText(p),
            })),
        };
    };

    const apply = async (
        text: string,
        secrets: null | StorageSecrets,
    ): Promise<IConfigEditorFailure[]> => {
        const { changes, creates, updates } = parseStorages(
            text,
            storages,
            secrets,
        );
        const failed: IConfigEditorFailure[] = [];
        // The new ones: tested, created, then made the default if asked.
        for (const { line, makeDefault, values } of creates) {
            try {
                try {
                    await api.storagesValidatePost(
                        toStorageValidateInput(values),
                    );
                } catch {
                    throw new Error(
                        __(
                            'Check the values for typos or invalid credentials, then try again.',
                        ),
                    );
                }
                const created = await postStorage(
                    api,
                    toStoragePostInput(values),
                );
                if (makeDefault) await api.storagesIdDefaultPut(created.id);
            } catch (err) {
                // Never log the values: they may hold the S3 secret key.
                getLogger(
                    '@busypeople/app/pages/admin/storages/code-view:apply',
                ).debug('failed to create a storage', describeError(err));
                failed.push({
                    key: `new:${line}.new`,
                    message:
                        storageErrorMessage(err) ??
                        (err instanceof Error && err.message
                            ? err.message
                            : __('Failed to create storage.')),
                });
            }
        }
        for (const update of updates) {
            const { initial, makeDefault, storage, values } = update;
            try {
                // Changed settings are tested first, as in the form.
                if (storageSettingsChanged(values, initial) && values.type) {
                    try {
                        await api.storagesValidatePost(
                            toStorageValidateInput({
                                ...values,
                                type: values.type,
                            }),
                        );
                    } catch {
                        throw new Error(
                            __(
                                'Check the values for typos or invalid credentials, then try again.',
                            ),
                        );
                    }
                }
                const patch = toStoragePatchInput(values, initial);
                if (Object.keys(patch).length) {
                    await api.storagesIdPatch(storage.id, patch);
                }
                if (makeDefault) await api.storagesIdDefaultPut(storage.id);
            } catch (err) {
                // Never log the values: they may hold the S3 secret key.
                getLogger(
                    '@busypeople/app/pages/admin/storages/code-view:apply',
                ).debug('failed to save a storage', {
                    id: storage.id,
                    ...describeError(err),
                });
                const message =
                    storageErrorMessage(err) ??
                    (err instanceof Error && err.message
                        ? err.message
                        : __('Failed to save changes.'));
                for (const change of changes.filter(
                    (c) => c.id === storage.id,
                )) {
                    failed.push({
                        key: `${change.id}.${change.field}`,
                        message,
                    });
                }
            }
        }
        onApplied();
        return failed;
    };

    // The S3 secret keys and the Azure Blob account keys, from the server
    // when it reveals them. An Azure Blob storage may have no key.
    const reveal = async (): Promise<StorageSecrets> => {
        const read = await Promise.all(
            storages
                .filter((s) => s.type === 's3' || s.type === 'azblob')
                .map(async (s) => {
                    const res = await api.storagesIdGet(s.id, true);
                    const settings = decodeSettings<{
                        account_key?: string;
                        secret_key?: string;
                    }>(res.data.settings);
                    return [
                        s.id,
                        s.type,
                        (s.type === 's3'
                            ? settings?.secret_key
                            : settings?.account_key) ?? '',
                    ] as const;
                }),
        );
        if (read.some(([, type, secret]) => type === 's3' && secret === '')) {
            throw new RevealError(
                __('The server doesn’t reveal the storages’ secret keys yet.'),
            );
        }
        return new Map(read.map(([id, , secret]) => [id, secret]));
    };

    return (
        <ConfigEditor<StorageSecrets>
            check={check}
            file={file}
            fileName={FILE_NAME}
            help={
                <ul
                    className={cn(
                        'flex',
                        'flex-col',
                        'gap-1.5',
                        'list-disc',
                        'pl-4',
                    )}
                >
                    <li>
                        {__(
                            'A [[storage]] table with an id changes that storage; an id no storage has is an error.',
                        )}
                    </li>
                    <li>
                        {__(
                            'The type of an existing storage can’t change: create another one instead.',
                        )}
                    </li>
                    <li>
                        {__(
                            'A table without an id creates a storage: give its type ("local", "s3" or "azblob"), its name and its settings.',
                        )}
                    </li>
                    <li>
                        {__(
                            'Changed or new settings are tested before they’re saved. S3 ones need the secret key, and changed Azure Blob ones their account key if they have one: type it, or include the secrets.',
                        )}
                    </li>
                    <li>
                        {__(
                            'Storages left out of the file stay as they are: delete them from the list.',
                        )}
                    </li>
                    <li>
                        {__(
                            'One storage is the default: set default = true on another to change it.',
                        )}
                    </li>
                </ul>
            }
            secrets={{ hide: maskStorages, reveal, show: revealStorages }}
            tools={({ problems, secrets, text }) => (
                <StorageTestTool
                    entries={parseStorages(text, storages, secrets).entries}
                    problems={problems}
                />
            )}
            onApply={apply}
        />
    );
}
