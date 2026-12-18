import * as React from 'react';

import { BackupSecretForm } from '@busypeople/app/pages/common/encryption/backup-secret-form';
import { MasterPasswordForm } from '@busypeople/app/pages/common/encryption/master-password-form';
import { RecoveryKeyStep } from '@busypeople/app/pages/common/encryption/recovery-key-step';
import { describeError } from '@busypeople/lib/error/describe';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useBackup from '@busypeople/ui/hooks/e2ee-backup/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { cn } from '@busypeople/ui/lib/utils';

/** What the card's dialog is doing. */
type Doing = 'password' | 'recovery' | 'setup' | null;

/**
 * The key backup, for a browser set up for encryption: set one up (a
 * reminder until then), open it on this device when another made it,
 * change its master password, make a new recovery key, or delete it.
 */
export function BackupCard() {
    const { __, __n } = useI18N();
    const backup = useBackup();
    const { getLogger } = useLogger();
    const [doing, setDoing] = React.useState<Doing>(null);
    // The recovery key to show, once made.
    const [recovery, setRecovery] = React.useState<null | string>(null);
    const [failed, setFailed] = React.useState(false);

    const close = () => {
        setDoing(null);
        setRecovery(null);
    };

    const remove = async () => {
        setFailed(false);
        try {
            await backup.remove();
        } catch (err) {
            getLogger('@busypeople/app/pages/common/encryption:backup').warn(
                'could not delete the backup',
                describeError(err),
            );
            setFailed(true);
        }
    };

    const body = (() => {
        switch (backup.status) {
            case 'loading':
                return <Skeleton className={cn('h-16', 'w-full')} />;
            case 'error':
                return (
                    <Alert variant="destructive">
                        <AlertDescription>
                            {__('The backup could not be read.')}
                        </AlertDescription>
                    </Alert>
                );
            case 'none':
                return (
                    <div className={cn('flex', 'flex-col', 'gap-4')}>
                        <Alert variant="warning">
                            <AlertDescription>
                                {__(
                                    'You have no backup yet: if you lose all your devices, your private chats can not be read again.',
                                )}
                            </AlertDescription>
                        </Alert>
                        <Button
                            className={cn('self-start')}
                            type="button"
                            onClick={() => setDoing('setup')}
                        >
                            {__('Set up a backup')}
                        </Button>
                    </div>
                );
            case 'locked':
                return (
                    <div className={cn('flex', 'flex-col', 'gap-4')}>
                        <p className={cn('text-sm')}>
                            {__(
                                'A backup was set up from another device. Open it here to back up this device’s keys too.',
                            )}
                        </p>
                        <BackupSecretForm
                            submit={__('Open the backup')}
                            onSubmit={backup.unlock}
                        />
                    </div>
                );
            case 'ready':
                return (
                    <div className={cn('flex', 'flex-col', 'gap-4')}>
                        {backup.withheld.length > 0 && (
                            <Alert>
                                <AlertDescription>
                                    {__n(
                                        'One workspace does not allow restoring its private chats: their history before the restore stays unreadable here.',
                                        '%d workspaces do not allow restoring their private chats: their history before the restore stays unreadable here.',
                                        backup.withheld.length,
                                        backup.withheld.length,
                                    )}
                                </AlertDescription>
                            </Alert>
                        )}
                        <p className={cn('text-sm')}>
                            {__(
                                'Your keys are backed up, encrypted: only your master password or your recovery key opens them.',
                            )}
                        </p>
                        {failed && (
                            <Alert variant="destructive">
                                <AlertDescription>
                                    {__('The backup could not be deleted.')}
                                </AlertDescription>
                            </Alert>
                        )}
                        <div className={cn('flex', 'flex-wrap', 'gap-2')}>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setDoing('password')}
                            >
                                {__('Change the master password')}
                            </Button>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setDoing('recovery')}
                            >
                                {__('Make a new recovery key')}
                            </Button>
                            <Button
                                confirmOnClick={{
                                    message: __(
                                        'If you lose all your devices then, your private chats can not be read again.',
                                    ),
                                    title: __('Delete the backup?'),
                                }}
                                type="button"
                                variant="destructive"
                                onClick={() => void remove()}
                            >
                                {__('Delete the backup')}
                            </Button>
                        </div>
                    </div>
                );
            default:
                return null;
        }
    })();

    if (backup.status === 'unavailable' || backup.status === 'restorable') {
        return null;
    }

    return (
        <Card>
            <CardHeader>
                <CardTitle>{__('Key backup')}</CardTitle>
                <CardDescription>
                    {__(
                        'Restores your private chats on a new device when none of yours is left.',
                    )}
                </CardDescription>
            </CardHeader>
            <CardContent>{body}</CardContent>
            <Dialog
                open={doing !== null}
                onOpenChange={(open) => !open && close()}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>
                            {doing === 'password'
                                ? __('Change the master password')
                                : doing === 'recovery'
                                  ? __('Make a new recovery key')
                                  : __('Set up a backup')}
                        </DialogTitle>
                        <DialogDescription>
                            {doing === 'recovery'
                                ? __(
                                      'The old recovery key stops working, and your keys are backed up again. Choose the master password (it may stay the same).',
                                  )
                                : __(
                                      'Choose a master password: you will need it, or the recovery key, to restore your keys.',
                                  )}
                        </DialogDescription>
                    </DialogHeader>
                    {recovery ? (
                        <RecoveryKeyStep text={recovery} onDone={close} />
                    ) : doing === 'password' ? (
                        <MasterPasswordForm
                            failure={__(
                                'The master password could not be changed.',
                            )}
                            submit={__('Change it')}
                            onSubmit={async (password) => {
                                await backup.changePassword(password);
                                close();
                            }}
                        />
                    ) : (
                        <MasterPasswordForm
                            failure={__('The backup could not be set up.')}
                            submit={__('Continue')}
                            onSubmit={async (password) => {
                                setRecovery(await backup.setUp(password));
                            }}
                        />
                    )}
                </DialogContent>
            </Dialog>
        </Card>
    );
}
