import * as React from 'react';

import { AddDeviceDialog } from '@busypeople/app/pages/common/encryption/add-device-dialog';
import { RevokeDialog } from '@busypeople/app/pages/common/encryption/revoke-dialog';
import { DateTime } from '@busypeople/lib/time/types';
import { Badge } from '@busypeople/ui/components/badge';
import { Button } from '@busypeople/ui/components/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import type { IE2EEDevice } from '@busypeople/ui/hooks/e2ee/context';
import useE2EE from '@busypeople/ui/hooks/e2ee/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

/**
 * The user's devices: the ones their identity signed are trusted, any
 * other (that the server would have slipped in) is flagged. A device can be
 * revoked; another browser can be added from here.
 */
export function DevicesCard() {
    const { __, locale } = useI18N();
    const { devices, status } = useE2EE();
    const [adding, setAdding] = React.useState(false);
    const [revoking, setRevoking] = React.useState<IE2EEDevice | null>(null);

    return (
        <Card>
            <CardHeader>
                <CardTitle>{__('Your devices')}</CardTitle>
                <CardDescription>
                    {__(
                        'Each device holds its own keys. Revoke one you no longer use, or that you lost.',
                    )}
                </CardDescription>
            </CardHeader>
            <CardContent className={cn('flex', 'flex-col', 'gap-4')}>
                <ul className={cn('divide-y', 'flex', 'flex-col')}>
                    {devices.map((device) => (
                        <li
                            className={cn(
                                'flex',
                                'flex-wrap',
                                'gap-2',
                                'items-center',
                                'py-3',
                            )}
                            key={device.id}
                        >
                            <div
                                className={cn(
                                    'flex',
                                    'flex-1',
                                    'flex-col',
                                    'min-w-0',
                                )}
                            >
                                <span
                                    className={cn(
                                        'flex',
                                        'flex-wrap',
                                        'gap-2',
                                        'items-center',
                                    )}
                                >
                                    <span
                                        className={cn(
                                            'font-medium',
                                            'truncate',
                                        )}
                                    >
                                        {device.name}
                                    </span>
                                    {device.current && (
                                        <Badge variant="secondary">
                                            {__('This device')}
                                        </Badge>
                                    )}
                                    {!device.trusted && (
                                        <Badge variant="destructive">
                                            {__('Not signed by you')}
                                        </Badge>
                                    )}
                                </span>
                                <span
                                    className={cn(
                                        'text-muted-foreground',
                                        'text-xs',
                                    )}
                                >
                                    {__(
                                        'Added on %s',
                                        DateTime.fromISO(device.createdAt)
                                            .setLocale(
                                                locale?.luxonCode ?? 'en-US',
                                            )
                                            .toLocaleString(DateTime.DATE_MED),
                                    )}
                                </span>
                                {!device.trusted && (
                                    <span
                                        className={cn(
                                            'text-destructive',
                                            'text-xs',
                                        )}
                                    >
                                        {__(
                                            'You never added this device: revoke it.',
                                        )}
                                    </span>
                                )}
                            </div>
                            {!device.current && (
                                <Button
                                    size="sm"
                                    type="button"
                                    variant="destructive"
                                    onClick={() => setRevoking(device)}
                                >
                                    {__('Revoke')}
                                </Button>
                            )}
                        </li>
                    ))}
                </ul>
                {status === 'ready' && (
                    <Button
                        className={cn('self-start')}
                        type="button"
                        onClick={() => setAdding(true)}
                    >
                        {__('Add a device')}
                    </Button>
                )}
                <AddDeviceDialog open={adding} onOpenChange={setAdding} />
                <RevokeDialog
                    device={revoking}
                    onOpenChange={(open) => !open && setRevoking(null)}
                />
            </CardContent>
        </Card>
    );
}
