import * as React from 'react';

import { DeviceNameForm } from '@busypeople/app/pages/common/encryption/device-name-form';
import { groupDigits } from '@busypeople/app/pages/common/encryption/schema';
import { describeError } from '@busypeople/lib/error/describe';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import { CopyButton } from '@busypeople/ui/components/copy-button';
import { QrCode } from '@busypeople/ui/components/qr-code';
import type { ILinkSession } from '@busypeople/ui/hooks/e2ee/context';
import useE2EE from '@busypeople/ui/hooks/e2ee/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { cn } from '@busypeople/ui/lib/utils';

import { LoaderCircleIcon } from 'lucide-react';

/**
 * A browser that doesn't hold the user's identity yet links to one of their
 * devices: it names itself, then shows a code (QR and text) and a
 * fingerprint, and waits for the other device to answer.
 */
export function LinkPanel() {
    const { __ } = useI18N();
    const { startLink } = useE2EE();
    const { getLogger } = useLogger();
    const [session, setSession] = React.useState<ILinkSession | null>(null);
    const [failed, setFailed] = React.useState(false);

    // Stops waiting when the page is left.
    React.useEffect(() => () => session?.cancel(), [session]);

    const start = async (name: string) => {
        setFailed(false);
        const next = await startLink(name);
        setSession(next);
        next.done.catch((err: unknown) => {
            if (err instanceof Error && err.message === 'cancelled') return;
            getLogger('@busypeople/app/pages/common/encryption:link').warn(
                'linking failed',
                describeError(err),
            );
            setSession(null);
            setFailed(true);
        });
    };

    if (!session) {
        return (
            <div className={cn('flex', 'flex-col', 'gap-4')}>
                {failed && (
                    <Alert variant="destructive">
                        <AlertDescription>
                            {__(
                                'Linking did not complete. The code may have expired: start again.',
                            )}
                        </AlertDescription>
                    </Alert>
                )}
                <DeviceNameForm
                    failure={__('The link could not be started.')}
                    submit={__('Show a link code')}
                    onSubmit={start}
                />
            </div>
        );
    }

    return (
        <div className={cn('flex', 'flex-col', 'gap-4', 'items-start')}>
            <p className={cn('text-muted-foreground', 'text-sm')}>
                {__(
                    'On a device where encryption is already set up, open Settings, then Encryption, choose "Add a device", and scan this code or paste it.',
                )}
            </p>
            <QrCode label={__('Link code')} size={224} value={session.code} />
            <div className={cn('flex', 'gap-2', 'items-center', 'max-w-full')}>
                <code
                    className={cn(
                        'bg-muted',
                        'break-all',
                        'px-2',
                        'py-1',
                        'rounded',
                        'text-xs',
                    )}
                >
                    {session.code}
                </code>
                <CopyButton
                    iconOnly
                    label={__('Copy the code')}
                    value={session.code}
                    variant="ghost"
                />
            </div>
            <div className={cn('flex', 'flex-col', 'gap-1')}>
                <span className={cn('text-sm')}>
                    {__('Check that the other device shows the same numbers:')}
                </span>
                <output
                    className={cn(
                        'font-mono',
                        'font-semibold',
                        'text-lg',
                        'tracking-wider',
                    )}
                >
                    {groupDigits(session.fingerprint, 4)}
                </output>
            </div>
            <p
                className={cn(
                    'flex',
                    'gap-2',
                    'items-center',
                    'text-muted-foreground',
                    'text-sm',
                )}
            >
                <LoaderCircleIcon className={cn('animate-spin', 'size-4')} />
                {__('Waiting for the other device…')}
            </p>
            <Button
                type="button"
                variant="outline"
                onClick={() => {
                    session.cancel();
                    setSession(null);
                }}
            >
                {__('Cancel')}
            </Button>
        </div>
    );
}
