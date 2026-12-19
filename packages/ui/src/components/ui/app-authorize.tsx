import { type ReactNode, useRef, useState } from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import { getServiceErrorCode } from '@busypeople/lib/error/service.error';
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
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

/** What the app (desktop or mobile) put in the address it opened. */
export interface IAppAuthorizeRequest {
    challenge: null | string;
    method: null | string;
    redirect: null | string;
    state: null | string;
}

interface IAppAuthorizeProps {
    /** Hands the code to the app (a full navigation by default). */
    navigate?: (url: string) => void;
    request: IAppAuthorizeRequest;
}

/** Leaves the page for the app's scheme or loopback server. */
const leave = (url: string) => window.location.assign(url);

/** A PKCE S256 challenge: 43 characters of unpadded base64url. */
const challengeShape = /^[\w-]{43}$/;

/** Whether the address carries a request the server can take. */
const complete = (r: IAppAuthorizeRequest) =>
    !!r.challenge &&
    challengeShape.test(r.challenge) &&
    r.method === 'S256' &&
    !!r.redirect &&
    !!r.state;

/** A card with a title and a message, and nothing to do. */
function Notice({ children, title }: { children: ReactNode; title: string }) {
    return (
        <Card className={cn('max-w-md', 'w-full')} data-slot="app-authorize">
            <CardHeader className={cn('text-center')}>
                <CardTitle>{title}</CardTitle>
                <CardDescription>{children}</CardDescription>
            </CardHeader>
        </Card>
    );
}

/**
 * Where the desktop or mobile app sends the user to sign in (`/app/authorize`):
 * signed in to the workspace in this browser, they choose to open the app,
 * which then gets its own session. The click is required: a page can't
 * hand a session to the app on its own. The code only works with the
 * app's secret (PKCE), so a link sent by someone else opens nothing.
 */
function AppAuthorize({ navigate = leave, request }: IAppAuthorizeProps) {
    const { __ } = useI18N();
    const { sessions } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();

    // Once asked, never twice: the code is used once.
    const sent = useRef(false);
    const [redirect, setRedirect] = useState<null | string>(null);
    const [failed, setFailed] = useState<'error' | 'invalid' | null>(null);
    const [busy, setBusy] = useState(false);

    if (!complete(request) || failed === 'invalid') {
        return (
            <Notice title={__('This link isn’t valid')}>
                {__('Start signing in again from the BusyPeople app.')}
            </Notice>
        );
    }

    const open = async () => {
        if (sent.current) return;
        sent.current = true;
        setBusy(true);
        setFailed(null);
        try {
            const res = await sessions.sessionsAppPost({
                code_challenge: request.challenge ?? '',
                code_challenge_method: 'S256',
                redirect_uri: request.redirect ?? '',
                state: request.state ?? '',
            });
            setRedirect(res.data.redirect);
            navigate(res.data.redirect);
        } catch (err) {
            getLogger('@busypeople/ui/components/app-authorize:open').debug(
                'failed to hand the sign-in to the app',
                describeError(err),
            );
            sent.current = false;
            const code = getServiceErrorCode(err);
            setFailed(
                code === 'InvalidRequest' || code === 'BadRequest'
                    ? 'invalid'
                    : 'error',
            );
        } finally {
            setBusy(false);
        }
    };

    if (redirect) {
        return (
            <Notice title={__('Opening BusyPeople…')}>
                <span
                    className={cn('flex', 'flex-col', 'gap-3', 'items-center')}
                >
                    <span>
                        {__(
                            'You can close this tab once the app is open. Nothing happened? Open it again.',
                        )}
                    </span>
                    <Button
                        variant="outline"
                        onClick={() => navigate(redirect)}
                    >
                        {__('Open BusyPeople again')}
                    </Button>
                </span>
            </Notice>
        );
    }

    return (
        <Card className={cn('max-w-md', 'w-full')} data-slot="app-authorize">
            <CardHeader
                className={cn(
                    'flex',
                    'flex-col',
                    'items-center',
                    'text-center',
                )}
            >
                <BPLogo className={cn('size-12')} />
                <CardTitle>{__('Open the BusyPeople app')}</CardTitle>
                <CardDescription>
                    {workspace?.name
                        ? __(
                              'The app will be signed in to %s, as you.',
                              workspace.name,
                          )
                        : __(
                              'The app will be signed in to this workspace, as you.',
                          )}
                </CardDescription>
            </CardHeader>
            <CardContent className={cn('text-muted-foreground', 'text-sm')}>
                {__(
                    'Didn’t start this from the BusyPeople app? Close this page.',
                )}
                {failed === 'error' && (
                    <p className={cn('mt-3', 'text-destructive')} role="alert">
                        {__('An error occurred, please try again.')}
                    </p>
                )}
            </CardContent>
            <CardFooter className={cn('flex', 'justify-center')}>
                <Button disabled={busy} onClick={() => void open()}>
                    {__('Open BusyPeople')}
                </Button>
            </CardFooter>
        </Card>
    );
}

export { AppAuthorize };
