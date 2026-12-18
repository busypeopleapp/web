import * as React from 'react';

import { defaultDeviceName } from '@busypeople/app/pages/common/encryption/schema';
import { describeError } from '@busypeople/lib/error/describe';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import type { IE2EEDevice } from '@busypeople/ui/hooks/e2ee/context';
import useE2EE from '@busypeople/ui/hooks/e2ee/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { cn } from '@busypeople/ui/lib/utils';

interface IRevokeDialogProps {
    /** The device to revoke; the dialog is open while set. */
    device: IE2EEDevice | null;
    onOpenChange: (open: boolean) => void;
}

/**
 * Revokes a device, asking first why. A device no longer used is just
 * revoked. A lost or stolen one still holds the identity and could sign
 * itself back in: the identity is replaced too, from this browser, and the
 * other devices are linked again.
 */
export function RevokeDialog({ device, onOpenChange }: IRevokeDialogProps) {
    const { __ } = useI18N();
    const { devices, reset, revoke } = useE2EE();
    const { getLogger } = useLogger();
    const [busy, setBusy] = React.useState(false);
    const [failed, setFailed] = React.useState(false);

    const run = async (lost: boolean) => {
        if (!device) return;
        setBusy(true);
        setFailed(false);
        try {
            await revoke(device.id);
            if (lost) {
                const current = devices.find((d) => d.current);
                await reset(
                    current?.name ?? defaultDeviceName(navigator.userAgent),
                );
            }
            onOpenChange(false);
        } catch (err) {
            getLogger('@busypeople/app/pages/common/encryption:revoke').warn(
                'could not revoke a device',
                { lost, ...describeError(err) },
            );
            setFailed(true);
        } finally {
            setBusy(false);
        }
    };

    return (
        <Dialog
            open={!!device}
            onOpenChange={(open) => {
                if (!open) setFailed(false);
                onOpenChange(open);
            }}
        >
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>
                        {__('Revoke "%s"?', device?.name ?? '')}
                    </DialogTitle>
                    <DialogDescription>
                        {__(
                            'It will no longer receive new encrypted messages. Why do you revoke it?',
                        )}
                    </DialogDescription>
                </DialogHeader>
                <div className={cn('flex', 'flex-col', 'gap-3', 'text-sm')}>
                    <p>
                        {__(
                            'I no longer use it: it is revoked. To use it again, link it again.',
                        )}
                    </p>
                    <p>
                        {__(
                            'It was lost or stolen: it still holds your identity, so a new identity is made with this device. Your other devices will have to be linked again, and the people who verified you will have to verify you again.',
                        )}
                    </p>
                </div>
                {failed && (
                    <Alert variant="destructive">
                        <AlertDescription>
                            {__('It could not be revoked.')}
                        </AlertDescription>
                    </Alert>
                )}
                <DialogFooter>
                    <Button
                        disabled={busy}
                        type="button"
                        variant="outline"
                        onClick={() => onOpenChange(false)}
                    >
                        {__('Cancel')}
                    </Button>
                    <Button
                        disabled={busy}
                        type="button"
                        variant="secondary"
                        onClick={() => void run(false)}
                    >
                        {__('I no longer use it')}
                    </Button>
                    <Button
                        disabled={busy}
                        type="button"
                        variant="destructive"
                        onClick={() => void run(true)}
                    >
                        {__('It was lost or stolen')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
