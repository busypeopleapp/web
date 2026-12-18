import { DeviceNameForm } from '@busypeople/app/pages/common/encryption/device-name-form';
import { LinkPanel } from '@busypeople/app/pages/common/encryption/link-panel';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useE2EE from '@busypeople/ui/hooks/e2ee/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

/**
 * Where this device stands with encryption, and what to do about it: set
 * it up, link it to another device, add it back once revoked, or that it's
 * ready. On the Encryption page, and in Home's "Get set up".
 */
export function EncryptionSetup() {
    const { __ } = useI18N();
    const { refresh, registerAgain, setUp, status } = useE2EE();
    switch (status) {
        case 'loading':
            return <Skeleton className={cn('h-40', 'w-full')} />;
        case 'unsupported':
            return (
                <Alert variant="destructive">
                    <AlertTitle>
                        {__('This browser can not encrypt')}
                    </AlertTitle>
                    <AlertDescription>
                        {__(
                            'It lacks what encryption needs, or blocks it (private browsing). Use another browser for private chats.',
                        )}
                    </AlertDescription>
                </Alert>
            );
        case 'error':
            return (
                <Alert variant="destructive">
                    <AlertTitle>
                        {__('Encryption could not be loaded')}
                    </AlertTitle>
                    <AlertDescription
                        className={cn('flex', 'flex-col', 'gap-2')}
                    >
                        {__('Check your connection, then try again.')}
                        <Button
                            size="sm"
                            type="button"
                            variant="outline"
                            onClick={refresh}
                        >
                            {__('Try again')}
                        </Button>
                    </AlertDescription>
                </Alert>
            );
        case 'none':
            return (
                <Card>
                    <CardHeader>
                        <CardTitle>{__('Set up encryption')}</CardTitle>
                        <CardDescription>
                            {__(
                                'Makes your identity, kept on your devices only, and makes this browser your first device. Then add your other devices from here.',
                            )}
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <DeviceNameForm
                            failure={__(
                                'Encryption could not be set up. Try again.',
                            )}
                            submit={__('Set up')}
                            onSubmit={setUp}
                        />
                    </CardContent>
                </Card>
            );
        case 'link':
            return (
                <Card>
                    <CardHeader>
                        <CardTitle>{__('Link this device')}</CardTitle>
                        <CardDescription>
                            {__(
                                'Encryption is set up on another of your devices. Link this one to it to read your private chats here.',
                            )}
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <LinkPanel />
                    </CardContent>
                </Card>
            );
        case 'revoked':
            return (
                <Card>
                    <CardHeader>
                        <CardTitle>{__('This device was revoked')}</CardTitle>
                        <CardDescription>
                            {__(
                                'It still holds your identity: add it back as a new device.',
                            )}
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <DeviceNameForm
                            failure={__(
                                'The device could not be added. Try again.',
                            )}
                            submit={__('Add it back')}
                            onSubmit={registerAgain}
                        />
                    </CardContent>
                </Card>
            );
        case 'ready':
            return (
                <Alert>
                    <AlertTitle>{__('Encryption is set up')}</AlertTitle>
                    <AlertDescription>
                        <p>
                            {__('This device can take part in private chats.')}
                        </p>
                        <p>
                            {__(
                                'Your keys are only on your devices. Clearing this site’s data in the browser deletes them here: keep another device linked.',
                            )}
                        </p>
                    </AlertDescription>
                </Alert>
            );
    }
}
