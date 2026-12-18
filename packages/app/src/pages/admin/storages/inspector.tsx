import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import {
    FormSection,
    StorageForm,
} from '@busypeople/app/pages/admin/storages/form';
import {
    postStorage,
    storageFormSchema,
    type StorageFormValues,
    storageFormValues,
    storageSettingsChanged,
    toStoragePatchInput,
    toStoragePostInput,
    storageErrorMessage,
} from '@busypeople/app/pages/admin/storages/schema';
import { describeError } from '@busypeople/lib/error/describe';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import { formatBytes } from '@busypeople/lib/numbers/format';
import {
    DATETIME_FULL,
    formatDateTimeLocalized,
} from '@busypeople/lib/time/format';
import type { StoragesStorageOutput } from '@busypeople/server/client/api';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@busypeople/ui/components/alert-dialog';
import { Badge } from '@busypeople/ui/components/badge';
import { Button } from '@busypeople/ui/components/button';
import {
    Field,
    FieldDescription,
    FieldGroup,
    FieldTitle,
} from '@busypeople/ui/components/field';
import { FormInput, FormSelect } from '@busypeople/ui/components/form';
import { Highlight } from '@busypeople/ui/components/highlight';
import { Input } from '@busypeople/ui/components/input';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { Star, Trash2 } from 'lucide-react';

interface IStorageInspectorProps {
    /** What the list was searched for: marked here too. */
    highlight?: string;
    /** Made the instance default: the others no longer are. */
    onDefault: (id: string) => void;
    /** Deleted: gone from the list. */
    onDeleted: (id: string) => void;
    /** Created or saved: the storage as the server returned it. */
    onSaved: (storage: StoragesStorageOutput) => void;
    /** The storage to change; none: a new one. */
    storage: null | StoragesStorageOutput;
}

/**
 * A storage, to change or make the default; or a new one, to create: its
 * type, name and driver settings, tested before they're saved.
 *
 * An Azure Blob storage is read again with its secrets first: its settings
 * are sent whole when they change, and its optional account key, redacted
 * in the list, would be lost.
 */
export function StorageInspector(props: IStorageInspectorProps) {
    if (props.storage?.type === 'azblob') {
        return <RevealedStorageInspector {...props} storage={props.storage} />;
    }
    return <StorageInspectorView {...props} settings={props.storage} />;
}

/** An Azure Blob storage, its account key read before its form is shown. */
function RevealedStorageInspector(
    props: IStorageInspectorProps & { storage: StoragesStorageOutput },
) {
    const { storages: api } = useAPI();
    const { id } = props.storage;
    const { data, error, loading } = useAPIQuery(
        () => api.storagesIdGet(id, true),
        [api, id],
        '@busypeople/app/pages/admin/storages/inspector:revealed',
    );
    if (loading) {
        return (
            <div className={cn('p-5')}>
                <Skeleton className={cn('h-96', 'rounded-xl')} />
            </div>
        );
    }
    return (
        <StorageInspectorView
            {...props}
            keyUnknown={!!error}
            settings={data ?? props.storage}
        />
    );
}

/**
 * The inspector itself. `settings` is the storage whose settings fill the
 * form: `storage`, or the same read with its secrets.
 */
function StorageInspectorView({
    highlight = '',
    keyUnknown = false,
    onDefault,
    onDeleted,
    onSaved,
    settings,
    storage,
}: IStorageInspectorProps & {
    /** Its secrets couldn't be read: an Azure Blob key may be missing. */
    keyUnknown?: boolean;
    settings: null | StoragesStorageOutput;
}) {
    const { __, __p, locale } = useI18N();
    const { storages: api } = useAPI();
    const { getLogger } = useLogger();
    const form = useForm<StorageFormValues>({
        defaultValues: storageFormValues(settings ?? undefined),
        resolver: zodResolver(storageFormSchema),
    });
    const values = useWatch({ control: form.control });
    const type = values.type;
    const [settingDefault, setSettingDefault] = useState(false);
    const [defaultError, setDefaultError] = useState<null | string>(null);
    const [deleting, setDeleting] = useState(false);
    const [deleteError, setDeleteError] = useState<null | string>(null);

    const remove = async () => {
        if (!storage) return;
        setDeleting(false);
        setDeleteError(null);
        try {
            await api.storagesIdDelete(storage.id);
            onDeleted(storage.id);
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/admin/storages/inspector:remove',
            ).debug('failed to delete a storage', {
                id: storage.id,
                ...describeError(err),
            });
            setDeleteError(
                storageErrorMessage(err) ??
                    __('The storage could not be deleted.'),
            );
        }
    };

    const initial = settings ? storageFormValues(settings) : null;
    // Changed settings (always, for a new one) must pass "Test settings".
    const requireTest =
        !initial ||
        storageSettingsChanged(values as StorageFormValues, initial);

    const onSubmit = async (submitted: StorageFormValues) => {
        const logger = getLogger(
            '@busypeople/app/pages/admin/storages/inspector:onSubmit',
        );
        try {
            let saved: StoragesStorageOutput;
            if (storage && initial) {
                const res = await api.storagesIdPatch(
                    storage.id,
                    toStoragePatchInput(submitted, initial),
                );
                saved = res.data;
            } else {
                if (!submitted.type) return;
                saved = await postStorage(
                    api,
                    toStoragePostInput({ ...submitted, type: submitted.type }),
                );
            }
            form.reset(storageFormValues(saved));
            onSaved(saved);
        } catch (err) {
            // Never log the request: it holds the secret keys.
            logger.debug('failed to save a storage', {
                id: storage?.id,
                ...describeError(err),
            });
            const handled = setServiceErrors(form, err, {
                conflict: {
                    field: 'name',
                    message: __('A storage with this name already exists.'),
                },
            });
            if (!handled) {
                form.setError('root', {
                    message: storage
                        ? __('Failed to save changes.')
                        : __('Failed to create storage.'),
                });
            }
        }
    };

    const setDefault = async () => {
        if (!storage) return;
        setSettingDefault(true);
        setDefaultError(null);
        try {
            await api.storagesIdDefaultPut(storage.id);
            onDefault(storage.id);
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/admin/storages/inspector:setDefault',
            ).debug('failed to set a storage as default', {
                id: storage.id,
                ...describeError(err),
            });
            setDefaultError(__('Failed to set as default.'));
        } finally {
            setSettingDefault(false);
        }
    };

    return (
        <div
            className={cn('flex', 'flex-col', 'gap-5', 'p-5')}
            data-slot="storage-inspector"
        >
            <div className={cn('flex', 'flex-col', 'gap-1')}>
                <span className={cn('text-muted-foreground', 'text-xs')}>
                    {__('Storage')}
                </span>
                <div
                    className={cn('flex', 'flex-wrap', 'gap-2', 'items-center')}
                >
                    <h2
                        className={cn(
                            'font-semibold',
                            'text-lg',
                            'tracking-tight',
                        )}
                    >
                        {storage ? (
                            <Highlight query={highlight} text={storage.name} />
                        ) : (
                            __('New storage')
                        )}
                    </h2>
                    {storage?.is_default && (
                        <Badge>
                            <Star className={cn('size-3')} />
                            {__p('storage', 'Default')}
                        </Badge>
                    )}
                </div>
                <p className={cn('text-muted-foreground', 'text-sm')}>
                    {__(
                        'Where the files of workspaces are kept. A workspace gets the default one when it’s created.',
                    )}
                </p>
            </div>

            <StorageForm
                form={form}
                id={storage?.id}
                isEdit={!!storage}
                requireTest={requireTest}
                submitLabel={storage ? __('Save') : __('Create')}
                submittingLabel={storage ? __('Saving...') : __('Creating...')}
                testPassedMessage={
                    storage
                        ? __('You can now save the changes.')
                        : __('You can now create the storage.')
                }
                onSubmit={onSubmit}
            >
                <FormSection
                    description={__(
                        'The driver type cannot be changed after creation.',
                    )}
                    title={__('Properties')}
                >
                    <FieldGroup>
                        {storage ? (
                            <Field>
                                <FieldTitle>{__('Storage type')}</FieldTitle>
                                <Input
                                    disabled
                                    value={
                                        storage.type === 'local'
                                            ? __('Local filesystem')
                                            : storage.type === 'azblob'
                                              ? __('Azure Blob')
                                              : __('S3 (or S3-compatible)')
                                    }
                                />
                            </Field>
                        ) : (
                            <FormSelect
                                control={form.control}
                                label={__('Storage type')}
                                name="type"
                                options={[
                                    {
                                        label: __('Local filesystem'),
                                        value: 'local',
                                    },
                                    {
                                        label: __('S3 (or S3-compatible)'),
                                        value: 's3',
                                    },
                                    {
                                        label: __('Azure Blob'),
                                        value: 'azblob',
                                    },
                                ]}
                                placeholder={__('Select a type...')}
                                required
                            />
                        )}
                        {(storage || type) && (
                            <FormInput
                                control={form.control}
                                description={__('Display name of the storage.')}
                                label={__('Name')}
                                name="name"
                                required
                            />
                        )}
                        {storage && (
                            <Field>
                                <FieldTitle>{__('Default storage')}</FieldTitle>
                                <FieldDescription>
                                    {storage.is_default
                                        ? __('This is the instance default.')
                                        : __(
                                              'Promote this storage to the instance default.',
                                          )}
                                </FieldDescription>
                                {!storage.is_default && (
                                    <Button
                                        className={cn('self-start')}
                                        confirmOnClick={{
                                            message: __(
                                                'This will replace the current default storage. Any existing default is automatically demoted.',
                                            ),
                                            title: __(
                                                'Set as default storage?',
                                            ),
                                        }}
                                        disabled={settingDefault}
                                        type="button"
                                        variant="outline"
                                        onClick={setDefault}
                                    >
                                        {settingDefault
                                            ? __('Setting...')
                                            : __('Set as default')}
                                    </Button>
                                )}
                            </Field>
                        )}
                    </FieldGroup>
                </FormSection>

                {keyUnknown && (
                    <Alert variant="destructive">
                        <AlertTitle>
                            {__('The account key couldn’t be read')}
                        </AlertTitle>
                        <AlertDescription>
                            {__(
                                'If this storage uses one, type it again before changing its settings, or it will be removed.',
                            )}
                        </AlertDescription>
                    </Alert>
                )}

                {(defaultError ?? deleteError) && (
                    <Alert variant="destructive">
                        <AlertTitle>{__('Error')}</AlertTitle>
                        <AlertDescription>
                            {defaultError ?? deleteError}
                        </AlertDescription>
                    </Alert>
                )}
            </StorageForm>

            {storage && (
                <Button
                    className={cn('self-start', 'text-destructive')}
                    type="button"
                    variant="ghost"
                    onClick={() => setDeleting(true)}
                >
                    <Trash2 className={cn('size-4')} />
                    {__('Delete this storage')}
                </Button>
            )}
            <AlertDialog open={deleting} onOpenChange={setDeleting}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {__('Delete “%s”?', storage?.name ?? '')}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {__('This can’t be undone.')}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>{__('Cancel')}</AlertDialogCancel>
                        <AlertDialogAction
                            className={cn('bg-destructive', 'text-white')}
                            onClick={() => void remove()}
                        >
                            {__('Delete')}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {storage && (
                <dl
                    className={cn(
                        'border',
                        'gap-x-4',
                        'gap-y-2',
                        'grid',
                        'grid-cols-[auto_minmax(0,1fr)]',
                        'px-4',
                        'py-3',
                        'rounded-lg',
                        'text-sm',
                    )}
                >
                    <dt className={cn('text-muted-foreground')}>
                        {__('Used')}
                    </dt>
                    <dd className={cn('tabular-nums')}>
                        {formatBytes(storage.used_bytes)}
                    </dd>
                    <dt className={cn('text-muted-foreground')}>
                        {__('Created')}
                    </dt>
                    <dd>
                        {formatDateTimeLocalized(
                            storage.created_at,
                            locale,
                            DATETIME_FULL,
                        )}
                    </dd>
                    <dt className={cn('text-muted-foreground')}>
                        {__('Changed')}
                    </dt>
                    <dd>
                        {formatDateTimeLocalized(
                            storage.updated_at,
                            locale,
                            DATETIME_FULL,
                        )}
                    </dd>
                </dl>
            )}
        </div>
    );
}
