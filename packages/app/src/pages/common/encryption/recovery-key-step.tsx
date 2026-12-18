import * as React from 'react';
import { useForm } from 'react-hook-form';

import {
    savedSchema,
    type SavedValues,
} from '@busypeople/app/pages/common/encryption/backup-schema';
import { Button } from '@busypeople/ui/components/button';
import { CopyButton } from '@busypeople/ui/components/copy-button';
import { Form, FormCheckbox, FormSubmit } from '@busypeople/ui/components/form';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { DownloadIcon } from 'lucide-react';

/**
 * The recovery key, shown once: copied or downloaded, and ticked as saved
 * before going on.
 */
export function RecoveryKeyStep({
    onDone,
    text,
}: {
    onDone: () => void;
    text: string;
}) {
    const { __ } = useI18N();
    const schema = React.useMemo(
        () =>
            savedSchema({
                unchecked: __('Save the recovery key first.'),
            }),
        [__],
    );
    const form = useForm<SavedValues>({
        defaultValues: { saved: false },
        resolver: zodResolver(schema),
    });

    const download = () => {
        const url = URL.createObjectURL(
            new Blob([`${__('BusyPeople recovery key')}\n\n${text}\n`], {
                type: 'text/plain',
            }),
        );
        const link = document.createElement('a');
        link.href = url;
        link.download = 'busy-people-recovery-key.txt';
        link.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className={cn('flex', 'flex-col', 'gap-4')}>
            <p className={cn('text-sm')}>
                {__(
                    'This is your recovery key. It opens your backup if you forget the master password. Keep it somewhere safe, apart from your devices: it is shown only now.',
                )}
            </p>
            <code
                className={cn(
                    'bg-muted',
                    'break-all',
                    'font-mono',
                    'p-3',
                    'rounded-md',
                    'text-sm',
                    'tracking-wider',
                )}
            >
                {text}
            </code>
            <div className={cn('flex', 'flex-wrap', 'gap-2')}>
                <CopyButton size="sm" value={text} />
                <Button
                    size="sm"
                    type="button"
                    variant="outline"
                    onClick={download}
                >
                    <DownloadIcon />
                    {__('Download')}
                </Button>
            </div>
            <Form form={form} onSubmit={() => onDone()}>
                <div className={cn('flex', 'flex-col', 'gap-4')}>
                    <FormCheckbox
                        control={form.control}
                        label={__('I saved my recovery key')}
                        name="saved"
                    />
                    <FormSubmit className={cn('self-start')}>
                        {__('Done')}
                    </FormSubmit>
                </div>
            </Form>
        </div>
    );
}
