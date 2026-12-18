import React from 'react';
import { useForm } from 'react-hook-form';

import {
    masterPasswordDefaults,
    masterPasswordSchema,
    type MasterPasswordValues,
} from '@busypeople/app/pages/common/encryption/backup-schema';
import { describeError } from '@busypeople/lib/error/describe';
import {
    Form,
    FormInput,
    FormRootError,
    FormSubmit,
} from '@busypeople/ui/components/form';
import useBackup from '@busypeople/ui/hooks/e2ee-backup/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';

interface IMasterPasswordFormProps {
    /** Said on the form when `onSubmit` fails. */
    failure: string;
    /** Uses the password, checked strong enough; throws on failure. */
    onSubmit: (password: string) => Promise<void>;
    submit: string;
}

/**
 * A new master password, typed twice and checked against the workspaces'
 * policy before use. It never leaves the browser: it only derives a key.
 */
export function MasterPasswordForm({
    failure,
    onSubmit,
    submit,
}: IMasterPasswordFormProps) {
    const { __ } = useI18N();
    const { checkPassword } = useBackup();
    const { getLogger } = useLogger();
    const schema = React.useMemo(
        () =>
            masterPasswordSchema({
                mismatch: __('The two passwords differ.'),
            }),
        [__],
    );
    const form = useForm<MasterPasswordValues>({
        defaultValues: masterPasswordDefaults,
        resolver: zodResolver(schema),
    });

    const submitted = async (values: MasterPasswordValues) => {
        try {
            const problem = await checkPassword(values.password);
            if (problem) {
                form.setError('password', { message: problem });
                return;
            }
            await onSubmit(values.password);
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/common/encryption:master-password',
            ).warn('could not use the master password', describeError(err));
            form.setError('root', { message: failure });
        }
    };

    return (
        <Form form={form} onSubmit={submitted}>
            <div className={cn('flex', 'flex-col', 'gap-4')}>
                <FormRootError />
                <FormInput
                    autoComplete="new-password"
                    control={form.control}
                    description={__(
                        'It opens your backup on a new device. It is not your login password, and it can not be reset: if you forget it, only the recovery key opens the backup.',
                    )}
                    label={__('Master password')}
                    name="password"
                    required
                    type="password"
                />
                <FormInput
                    autoComplete="new-password"
                    control={form.control}
                    label={__('Master password, again')}
                    name="confirmation"
                    required
                    type="password"
                />
                <FormSubmit className={cn('self-start')}>{submit}</FormSubmit>
            </div>
        </Form>
    );
}
