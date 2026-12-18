import { useForm, useWatch } from 'react-hook-form';

import {
    backupSecretDefaults,
    backupSecretSchema,
    type BackupSecretValues,
    toBackupSecret,
} from '@busypeople/app/pages/common/encryption/backup-schema';
import { describeError } from '@busypeople/lib/error/describe';
import {
    Form,
    FormInput,
    FormRootError,
    FormSelect,
    FormSubmit,
} from '@busypeople/ui/components/form';
import type { BackupSecret } from '@busypeople/ui/hooks/e2ee-backup/context';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';

interface IBackupSecretFormProps {
    /** Uses the secret; throws when it doesn't open the backup. */
    onSubmit: (secret: BackupSecret) => Promise<void>;
    submit: string;
}

/** Opens the backup with the master password, or the recovery key. */
export function BackupSecretForm({ onSubmit, submit }: IBackupSecretFormProps) {
    const { __ } = useI18N();
    const { getLogger } = useLogger();
    const form = useForm<BackupSecretValues>({
        defaultValues: backupSecretDefaults,
        resolver: zodResolver(backupSecretSchema),
    });
    const kind = useWatch({ control: form.control, name: 'kind' });

    const submitted = async (values: BackupSecretValues) => {
        try {
            await onSubmit(toBackupSecret(values));
        } catch (err) {
            getLogger('@busypeople/app/pages/common/encryption:backup').debug(
                'could not open the backup',
                describeError(err),
            );
            form.setError('value', {
                message:
                    values.kind === 'password'
                        ? __('This master password does not open the backup.')
                        : __('This recovery key does not open the backup.'),
            });
        }
    };

    return (
        <Form form={form} onSubmit={submitted}>
            <div className={cn('flex', 'flex-col', 'gap-4')}>
                <FormRootError />
                <FormSelect
                    control={form.control}
                    label={__('Open it with')}
                    name="kind"
                    options={[
                        { label: __('My master password'), value: 'password' },
                        { label: __('My recovery key'), value: 'recovery' },
                    ]}
                />
                <FormInput
                    autoComplete={
                        kind === 'password' ? 'current-password' : 'off'
                    }
                    control={form.control}
                    label={
                        kind === 'password'
                            ? __('Master password')
                            : __('Recovery key')
                    }
                    name="value"
                    required
                    type={kind === 'password' ? 'password' : 'text'}
                />
                <FormSubmit className={cn('self-start')}>{submit}</FormSubmit>
            </div>
        </Form>
    );
}
