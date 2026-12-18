import { BackupSecretForm } from '@busypeople/app/pages/common/encryption/backup-secret-form';
import { defaultDeviceName } from '@busypeople/app/pages/common/encryption/schema';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import useBackup from '@busypeople/ui/hooks/e2ee-backup/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

/**
 * For a browser without keys: restore them from the backup instead of
 * linking, when no other device is left. The other members' devices then
 * add this one to each private chat; its history reads from the backup.
 */
export function RestoreCard() {
    const { __ } = useI18N();
    const { restore, status } = useBackup();
    if (status !== 'restorable') return null;

    return (
        <Card>
            <CardHeader>
                <CardTitle>{__('Restore from your backup')}</CardTitle>
                <CardDescription>
                    {__(
                        'No other device left? Open your key backup with your master password or your recovery key.',
                    )}
                </CardDescription>
            </CardHeader>
            <CardContent className={cn('flex', 'flex-col', 'gap-4')}>
                <BackupSecretForm
                    submit={__('Restore')}
                    onSubmit={(secret) =>
                        restore(secret, defaultDeviceName(navigator.userAgent))
                    }
                />
            </CardContent>
        </Card>
    );
}
