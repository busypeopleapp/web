import * as React from 'react';

import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import { BackupCard } from '@busypeople/app/pages/common/encryption/backup-card';
import { DevicesCard } from '@busypeople/app/pages/common/encryption/devices-card';
import { RestoreCard } from '@busypeople/app/pages/common/encryption/restore-card';
import { defaultDeviceName } from '@busypeople/app/pages/common/encryption/schema';
import { EncryptionSetup } from '@busypeople/app/pages/common/encryption/setup';
import { MoreSettingsSection } from '@busypeople/app/pages/common/preferences/more';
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
import useE2EE from '@busypeople/ui/hooks/e2ee/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { cn } from '@busypeople/ui/lib/utils';

/**
 * Starts over with a new identity: every device must be linked again, and
 * the encrypted history kept only on the old devices can't be read here.
 */
function StartOverCard() {
    const { __ } = useI18N();
    const { devices, reset } = useE2EE();
    const { getLogger } = useLogger();
    const [failed, setFailed] = React.useState(false);

    const startOver = async () => {
        setFailed(false);
        const current = devices.find((d) => d.current);
        try {
            await reset(
                current?.name ?? defaultDeviceName(navigator.userAgent),
            );
        } catch (err) {
            getLogger('@busypeople/app/pages/common/encryption').warn(
                'could not start over',
                describeError(err),
            );
            setFailed(true);
        }
    };

    return (
        <Card>
            <CardHeader>
                <CardTitle>{__('Start over')}</CardTitle>
                <CardDescription>
                    {__(
                        'If you lost all your other devices, make a new identity with this one. Your other devices will have to be linked again, and the people you verified will have to verify you again.',
                    )}
                </CardDescription>
            </CardHeader>
            <CardContent className={cn('flex', 'flex-col', 'gap-4')}>
                {failed && (
                    <Alert variant="destructive">
                        <AlertDescription>
                            {__('A new identity could not be made.')}
                        </AlertDescription>
                    </Alert>
                )}
                <Button
                    className={cn('self-start')}
                    confirmOnClick={{
                        message: __(
                            'Your other devices stop receiving new encrypted messages until they are linked again. Messages encrypted before can only be read where they already are.',
                        ),
                        title: __('Make a new identity?'),
                    }}
                    type="button"
                    variant="destructive"
                    onClick={() => void startOver()}
                >
                    {__('Make a new identity')}
                </Button>
            </CardContent>
        </Card>
    );
}

/**
 * End-to-end encryption for private chats: setting it up, linking this
 * browser to the user's other devices, and managing them.
 */
const Encryption = () => {
    const { __ } = useI18N();
    const { status } = useE2EE();

    useCompactPage({
        description: __(
            'Keys that keep your private chats readable only by their members.',
        ),
        title: __('Encryption'),
    });

    const main = <EncryptionSetup />;

    const listed =
        status === 'link' || status === 'ready' || status === 'revoked';

    // Wide screens: the keys on the left, the devices on the right; one
    // column (in this order) otherwise, and while it's being set up.
    return (
        <div
            className={cn(
                'gap-6',
                'grid',
                'items-start',
                'w-full',

                listed ? 'xl:grid-cols-2' : 'max-w-3xl',
            )}
        >
            <div className={cn('xl:col-span-2')}>{main}</div>
            {status === 'link' && <RestoreCard />}
            {status === 'ready' && <BackupCard />}
            {listed && (
                <div
                    className={cn(
                        'xl:col-start-2',
                        'xl:row-span-2',
                        'xl:row-start-2',
                    )}
                >
                    <DevicesCard />
                </div>
            )}
            {listed && <StartOverCard />}
            <div className={cn('mt-4', 'xl:col-span-2')}>
                <MoreSettingsSection />
            </div>
        </div>
    );
};

export default Encryption;
