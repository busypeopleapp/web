import React, { useEffect, useState } from 'react';
import { useWatch } from 'react-hook-form';
import type { UseFormReturn } from 'react-hook-form';

import {
    storageErrorMessage,
    toStorageValidateInput,
} from '@busypeople/app/pages/admin/storages/schema';
import type { StorageFormValues } from '@busypeople/app/pages/admin/storages/schema';
import { describeError } from '@busypeople/lib/error/describe';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from '@busypeople/ui/components/collapsible';
import { FieldGroup } from '@busypeople/ui/components/field';
import {
    Form,
    FormInput,
    FormRootError,
    FormSubmit,
    FormSwitch,
} from '@busypeople/ui/components/form';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { cn } from '@busypeople/ui/lib/utils';

import { CheckCircle2, ChevronRight, FlaskConical, Save } from 'lucide-react';

/** A titled part of the form, in its panel. */
export function FormSection({
    children,
    description,
    title,
}: {
    children: React.ReactNode;
    description?: React.ReactNode;
    title: React.ReactNode;
}) {
    return (
        <section className={cn('flex', 'flex-col', 'gap-4')}>
            <header>
                <h3 className={cn('font-semibold', 'text-sm')}>{title}</h3>
                {description && (
                    <p className={cn('text-muted-foreground', 'text-sm')}>
                        {description}
                    </p>
                )}
            </header>
            {children}
        </section>
    );
}

interface IStorageFormProps {
    /** The sections before the settings: type, name… */
    children: React.ReactNode;
    form: UseFormReturn<StorageFormValues>;
    /** The edited storage, for the logs. */
    id?: string;
    /** Whether the edit page shows the settings (secret key redacted). */
    isEdit?: boolean;
    onSubmit: (values: StorageFormValues) => Promise<void>;
    /** Whether submitting needs a successful "Test settings" first. */
    requireTest: boolean;
    submitLabel: string;
    submittingLabel: string;
    /** What the success alert of a test says. */
    testPassedMessage: string;
}

/**
 * The storage form, in its panel: the given sections, the
 * settings of the selected type, and the "Test settings" and submit
 * buttons. A change of type or settings invalidates a previous test.
 */
export function StorageForm({
    children,
    form,
    id,
    isEdit = false,
    onSubmit,
    requireTest,
    submitLabel,
    submittingLabel,
    testPassedMessage,
}: IStorageFormProps) {
    const { __, __p } = useI18N();
    const { storages: storagesApi } = useAPI();
    const { getLogger } = useLogger();
    const type = useWatch({ control: form.control, name: 'type' });

    const [testing, setTesting] = useState(false);
    const [testPassed, setTestPassed] = useState(false);
    const [testError, setTestError] = useState<string | null>(null);

    // Any change of type or settings invalidates a previous successful test.
    useEffect(() => {
        const { unsubscribe } = form.watch((_, { name }) => {
            if (name === 'name') {
                return;
            }
            setTestPassed(false);
            setTestError(null);
        });
        return unsubscribe;
    }, [form]);

    const onTest = async () => {
        const logger = getLogger(
            '@busypeople/app/pages/admin/storages/form:onTest',
        );
        // Show the form's errors instead of testing invalid values.
        if (!(await form.trigger())) {
            return;
        }
        const values = form.getValues();
        if (!values.type) {
            return;
        }
        setTesting(true);
        setTestPassed(false);
        setTestError(null);
        try {
            await storagesApi.storagesValidatePost(
                toStorageValidateInput({ ...values, type: values.type }),
            );
            setTestPassed(true);
        } catch (err) {
            // Never log the settings: they hold the secret keys.
            logger.debug('storage settings validation failed', {
                id,
                storageType: values.type,
                ...describeError(err),
            });
            // The driver's message says what's wrong, when there's one.
            setTestError(
                storageErrorMessage(err) ??
                    __(
                        'Check the values for typos or invalid credentials, then try again.',
                    ),
            );
        } finally {
            setTesting(false);
        }
    };

    return (
        <Form
            className={cn('flex', 'flex-col', 'gap-6', 'w-full')}
            form={form}
            onSubmit={onSubmit}
        >
            {children}

            {type === 'local' && (
                <FormSection
                    description={__('Driver-specific configuration.')}
                    title={__('Local filesystem settings')}
                >
                    <FieldGroup>
                        <FormInput
                            control={form.control}
                            controlClassName={cn('max-w-md')}
                            description={__(
                                'Absolute path on the host filesystem.',
                            )}
                            label={__('Root path')}
                            name="local.root_path"
                            placeholder={
                                isEdit
                                    ? undefined
                                    : '/var/lib/busypeople/storage'
                            }
                        />
                        <FormInput
                            control={form.control}
                            controlClassName={cn('max-w-32')}
                            description={__(
                                'Octal permission bits applied to created files (e.g. 644).',
                            )}
                            label={__('File mode')}
                            name="local.file_mode"
                            placeholder={isEdit ? undefined : '644'}
                            required
                        />
                    </FieldGroup>
                </FormSection>
            )}

            {type === 's3' && (
                <FormSection
                    description={
                        isEdit
                            ? __(
                                  'Driver-specific configuration. The secret key is redacted — re-enter it to validate or save.',
                              )
                            : __('Driver-specific configuration.')
                    }
                    title={__('S3 settings')}
                >
                    <FieldGroup>
                        <FormInput
                            control={form.control}
                            controlClassName={cn('max-w-md')}
                            label={__('Bucket')}
                            name="s3.bucket"
                        />
                        <FormInput
                            control={form.control}
                            controlClassName={cn('max-w-sm')}
                            label={__('Region')}
                            name="s3.region"
                            placeholder={isEdit ? undefined : 'us-east-1'}
                        />
                        <FormInput
                            control={form.control}
                            controlClassName={cn('max-w-md')}
                            description={__(
                                'Full endpoint URL (e.g. https://s3.amazonaws.com).',
                            )}
                            label={__('Endpoint')}
                            name="s3.endpoint"
                        />
                        <FormInput
                            control={form.control}
                            controlClassName={cn('max-w-md')}
                            label={__('Access key')}
                            name="s3.access_key"
                        />
                        <FormInput
                            autoComplete="new-password"
                            control={form.control}
                            controlClassName={cn('max-w-md')}
                            ignorePasswordManagers
                            label={__('Secret key')}
                            name="s3.secret_key"
                            placeholder={
                                isEdit ? __('Re-enter to update') : undefined
                            }
                            type="password"
                        />
                        <FormSwitch
                            control={form.control}
                            description={__(
                                'Use path-style addressing instead of virtual-hosted style.',
                            )}
                            label={__('Path-style URLs')}
                            name="s3.use_path_style"
                        />
                    </FieldGroup>
                </FormSection>
            )}

            {type === 'azblob' && (
                <FormSection
                    description={__('Driver-specific configuration.')}
                    title={__('Azure Blob settings')}
                >
                    <FieldGroup>
                        <FormInput
                            control={form.control}
                            controlClassName={cn('max-w-md')}
                            description={__(
                                'The account’s blob endpoint (e.g. https://myaccount.blob.core.windows.net/).',
                            )}
                            label={__('Account URL')}
                            name="azblob.account_url"
                            placeholder={
                                isEdit
                                    ? undefined
                                    : 'https://myaccount.blob.core.windows.net/'
                            }
                            required
                        />
                        <FormInput
                            control={form.control}
                            controlClassName={cn('max-w-sm')}
                            description={__(
                                'An existing container: BusyPeople never creates it.',
                            )}
                            label={__('Container')}
                            name="azblob.container"
                            required
                        />
                    </FieldGroup>
                    <p className={cn('text-muted-foreground', 'text-sm')}>
                        {__(
                            'Without an account key, the server signs in to Azure with its own identity (Entra ID). That identity needs the Storage Blob Data Contributor role on the account or the container: a missing role is the usual cause of a failed test.',
                        )}
                    </p>
                    <Collapsible
                        defaultOpen={!!form.getValues('azblob.account_key')}
                    >
                        <CollapsibleTrigger
                            className={cn(
                                'cursor-pointer',
                                'flex',
                                'font-medium',
                                'gap-2',
                                'group',
                                'items-center',
                                'text-sm',
                            )}
                            type="button"
                        >
                            <ChevronRight
                                aria-hidden
                                className={cn(
                                    'group-data-[state=open]:rotate-90',
                                    'shrink-0',
                                    'size-4',
                                    'transition-transform',
                                )}
                            />
                            {__p('storage-settings', 'Development')}
                        </CollapsibleTrigger>
                        <CollapsibleContent className={cn('pt-4')}>
                            <FormInput
                                autoComplete="new-password"
                                control={form.control}
                                controlClassName={cn('max-w-md')}
                                description={__(
                                    'The account’s shared key, only to use Azurite during local development. Leave it empty in production.',
                                )}
                                ignorePasswordManagers
                                label={__('Account key')}
                                name="azblob.account_key"
                                // Never shown: only the code view, with its
                                // secrets, writes it out.
                                revealable={false}
                                type="password"
                            />
                        </CollapsibleContent>
                    </Collapsible>
                </FormSection>
            )}

            {testError && (
                <Alert variant="destructive">
                    <AlertTitle>{__('Settings are invalid')}</AlertTitle>
                    <AlertDescription>{testError}</AlertDescription>
                </Alert>
            )}

            {testPassed && (
                <Alert>
                    <CheckCircle2 className={cn('size-4')} />
                    <AlertTitle>{__('Settings are valid')}</AlertTitle>
                    <AlertDescription>{testPassedMessage}</AlertDescription>
                </Alert>
            )}

            <FormRootError />

            {type && (
                <div className={cn('flex', 'gap-3')}>
                    <Button
                        disabled={testing}
                        type="button"
                        variant="outline"
                        onClick={onTest}
                    >
                        <FlaskConical className={cn('size-4')} />
                        {testing ? __('Testing...') : __('Test settings')}
                    </Button>
                    <FormSubmit disabled={requireTest && !testPassed}>
                        <Save className={cn('size-4')} />
                        {form.formState.isSubmitting
                            ? submittingLabel
                            : submitLabel}
                    </FormSubmit>
                </div>
            )}
        </Form>
    );
}
