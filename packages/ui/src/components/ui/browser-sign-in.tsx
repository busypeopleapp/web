import { useState } from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import BPLogo from '@busypeople/ui/components/bp-logo';
import { Button } from '@busypeople/ui/components/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import { SignOutNotice } from '@busypeople/ui/components/sign-out-notice';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

/**
 * The sign-in page when the platform owns the session (the desktop app):
 * one button that opens the sign-in in the system browser, where the
 * workspace's usual methods and second factor apply. Says why the last
 * session ended, if the server did.
 */
function BrowserSignIn() {
    const { __ } = useI18N();
    const { signIn, signOutMethod, signOutReason } = useAuth();
    const { signIn: methods, workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const [busy, setBusy] = useState(false);
    const [opened, setOpened] = useState(false);
    const [failed, setFailed] = useState(false);

    const open = async () => {
        if (!signIn) return;
        setBusy(true);
        setFailed(false);
        try {
            await signIn();
            setOpened(true);
        } catch (error) {
            getLogger('@busypeople/ui/components/browser-sign-in:open').warn(
                'opening the browser failed',
                describeError(error),
            );
            setFailed(true);
        } finally {
            setBusy(false);
        }
    };

    return (
        <Card className={cn('max-w-md', 'w-full')} data-slot="browser-sign-in">
            <CardHeader
                className={cn(
                    'flex',
                    'flex-col',
                    'items-center',
                    'text-center',
                )}
            >
                <BPLogo className={cn('size-12')} />
                <CardTitle>
                    {workspace
                        ? __('Sign in to %s', workspace.name)
                        : __('Sign in to BusyPeople')}
                </CardTitle>
                <CardDescription>
                    {opened
                        ? __(
                              'Finish signing in in your browser: BusyPeople continues here once you’re signed in.',
                          )
                        : __(
                              'You sign in in your browser, the way your workspace signs you in.',
                          )}
                </CardDescription>
            </CardHeader>
            <CardContent className={cn('flex', 'flex-col', 'gap-3')}>
                <SignOutNotice
                    connections={methods?.connections}
                    method={signOutMethod}
                    reason={signOutReason}
                />
                {failed && (
                    <Alert variant="destructive">
                        <AlertDescription>
                            {__('Your browser couldn’t be opened. Try again.')}
                        </AlertDescription>
                    </Alert>
                )}
            </CardContent>
            <CardFooter className={cn('flex', 'justify-center')}>
                <Button
                    disabled={busy || !signIn}
                    size="lg"
                    onClick={() => void open()}
                >
                    {opened
                        ? __('Open the browser again')
                        : __('Sign in in your browser')}
                </Button>
            </CardFooter>
        </Card>
    );
}

export { BrowserSignIn };
