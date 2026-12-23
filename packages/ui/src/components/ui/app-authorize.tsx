import { type ReactNode, useEffect, useRef, useState } from 'react';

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
import { CopyButton } from '@busypeople/ui/components/copy-button';
import useAPI from '@busypeople/ui/hooks/api/use';
import useRecentAuth from '@busypeople/ui/hooks/auth/use-recent-auth';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

/**
 * The `redirect_uri` of an app that can't take the code itself (a command
 * line app over SSH): the page shows the code, for the user to type there.
 */
export const OUT_OF_BAND_REDIRECT = 'urn:ietf:wg:oauth:2.0:oob';

/** What the app (desktop, mobile or command line) put in the address it opened. */
export interface IAppAuthorizeRequest {
    challenge: null | string;
    /**
     * What the app asks: `signin` (none: the same), a session of its own;
     * `reauth`, that the user confirm it is them, for its session.
     */
    intent?: null | string;
    method: null | string;
    redirect: null | string;
    state: null | string;
}

interface IAppAuthorizeProps {
    /** Hands the code to the app (a full navigation by default). */
    navigate?: (url: string) => void;
    request: IAppAuthorizeRequest;
}

/** A code to type in the app, and until when it works. */
interface IShownCode {
    code: string;
    /** When it expires, in ms since the epoch; null: not said. */
    expires: null | number;
    /** It confirms it is the user (`intent=reauth`), not a sign-in. */
    reauth: boolean;
}

/** Leaves the page for the app's scheme or loopback server. */
const leave = (url: string) => window.location.assign(url);

/** A PKCE S256 challenge: 43 characters of unpadded base64url. */
const challengeShape = /^[\w-]{43}$/;

/** Whether the address carries a request the server can take. */
const complete = (r: IAppAuthorizeRequest) =>
    (!r.intent || r.intent === 'signin' || r.intent === 'reauth') &&
    !!r.challenge &&
    challengeShape.test(r.challenge) &&
    r.method === 'S256' &&
    !!r.redirect &&
    !!r.state;

/**
 * The code as the user reads it: upper case, in groups of 4 joined by
 * dashes (`7KQ4-M2XH-9TBD`). The app ignores case, spaces and dashes.
 */
const readable = (code: string) =>
    (code.toUpperCase().match(/.{1,4}/g) ?? []).join('-');

/** A duration as `m:ss`. */
const minutes = (ms: number) => {
    const s = Math.max(0, Math.ceil(ms / 1000));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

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
 * The code to type in the app (out of band), with a copy button and how
 * long it still works; once expired, only that it did.
 */
function ShownCode({ code, expires, reauth }: IShownCode) {
    const { __ } = useI18N();
    const [now, setNow] = useState(() => Date.now());
    const left = expires === null ? null : expires - now;
    const expired = left !== null && left <= 0;

    // Ticks while it counts down.
    useEffect(() => {
        if (expires === null || expired) return;
        const timer = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(timer);
    }, [expired, expires]);

    if (expired) {
        return (
            <Notice title={__('This code has expired')}>
                {reauth
                    ? __('Start again from the command line.')
                    : __('Start signing in again from the command line.')}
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
                <CardTitle>
                    {reauth
                        ? __('Your confirmation code')
                        : __('Your sign-in code')}
                </CardTitle>
                <CardDescription>
                    {__('Type it in the terminal where you ran the command.')}
                </CardDescription>
            </CardHeader>
            <CardContent
                className={cn('flex', 'flex-col', 'gap-3', 'items-center')}
            >
                <p
                    className={cn(
                        'font-mono',
                        'font-semibold',
                        'select-all',
                        'text-3xl',
                        'tracking-widest',
                    )}
                    data-slot="app-authorize-code"
                >
                    {readable(code)}
                </p>
                <CopyButton value={code.toUpperCase()} />
                {left !== null && (
                    <p
                        className={cn('text-muted-foreground', 'text-sm')}
                        data-slot="app-authorize-expires"
                    >
                        {__('Expires in %s', minutes(left))}
                    </p>
                )}
            </CardContent>
        </Card>
    );
}

/**
 * Where a desktop, mobile or command line app sends the user to sign in
 * (`/app/authorize`): signed in in this browser, they choose to sign the
 * app in, which then gets its own session, in the workspace, or outside
 * any on the admin host (instance admins only). The click is required: a
 * page can't hand a session to the app on its own. The code only works
 * with the app's secret (PKCE), so a link sent by someone else opens
 * nothing.
 *
 * With `intent=reauth`, the app asks the user to confirm it is them
 * instead, for its own session (the desktop app's webview can't use
 * security keys, passkeys or providers): a browser session that didn't
 * confirm it recently is asked to first, with the browser's own dialog and
 * every method it has (a provider comes back here, with the whole query),
 * then the user clicks again to open the app.
 *
 * The browser hands the code to the app (its scheme or loopback server);
 * out of band (`redirect_uri` `urn:ietf:wg:oauth:2.0:oob`, an app that
 * can't take it, such as a command line app over SSH), the page shows the
 * code instead, for the user to type in the app.
 */
function AppAuthorize({ navigate = leave, request }: IAppAuthorizeProps) {
    const { __ } = useI18N();
    const { sessions } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const { dialog: confirm, run } = useRecentAuth();
    const reauth = request.intent === 'reauth';

    // Once asked, never twice: the code is used once.
    const sent = useRef(false);
    const [redirect, setRedirect] = useState<null | string>(null);
    const [shown, setShown] = useState<IShownCode | null>(null);
    const [failed, setFailed] = useState<
        'error' | 'invalid' | 'notAdmin' | null
    >(null);
    const [busy, setBusy] = useState(false);

    if (!complete(request) || failed === 'invalid') {
        return (
            <Notice title={__('This link isn’t valid')}>
                {reauth
                    ? __('Start again from the app or the command line.')
                    : __(
                          'Start signing in again from the app or the command line.',
                      )}
            </Notice>
        );
    }
    if (failed === 'notAdmin') {
        return (
            <Notice title={__('Not available here')}>
                {__(
                    'Only instance administrators can sign an app in from here. Open it from a workspace instead.',
                )}
            </Notice>
        );
    }

    const outOfBand = request.redirect === OUT_OF_BAND_REDIRECT;

    const open = async () => {
        if (sent.current) return;
        sent.current = true;
        setBusy(true);
        setFailed(null);
        try {
            const input = {
                code_challenge: request.challenge ?? '',
                code_challenge_method: 'S256' as const,
                redirect_uri: request.redirect ?? '',
                state: request.state ?? '',
            };
            // To confirm it is them, a recent sign-in in this browser:
            // asked first when there is none.
            const res = reauth
                ? await run(() =>
                      sessions.sessionsAppPost({
                          ...input,
                          intent: 'reauth',
                      }),
                  )
                : await sessions.sessionsAppPost(input);
            // Not confirmed: the user can click again.
            if (!res) {
                sent.current = false;
                return;
            }
            const to = res.data.redirect;
            // No redirect (out of band): the user types the code.
            if (!to) {
                const expires = Date.parse(res.data.expires);
                setShown({
                    code: res.data.code,
                    expires: Number.isNaN(expires) ? null : expires,
                    reauth,
                });
                return;
            }
            setRedirect(to);
            navigate(to);
        } catch (err) {
            getLogger('@busypeople/ui/components/app-authorize:open').debug(
                reauth
                    ? 'failed to hand the confirmation to the app'
                    : 'failed to hand the sign-in to the app',
                describeError(err),
            );
            sent.current = false;
            const code = getServiceErrorCode(err);
            setFailed(
                code === 'NotInstanceAdmin'
                    ? 'notAdmin'
                    : code === 'InvalidRequest' || code === 'BadRequest'
                      ? 'invalid'
                      : 'error',
            );
        } finally {
            setBusy(false);
        }
    };

    if (shown) return <ShownCode {...shown} />;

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
                <CardTitle>
                    {reauth
                        ? __('Confirm it’s you for the BusyPeople app')
                        : __('Sign in a BusyPeople app')}
                </CardTitle>
                <CardDescription>
                    {reauth
                        ? workspace?.name
                            ? __(
                                  'Before a change to your account in %s, the app asks you to confirm it’s you in this browser.',
                                  workspace.name,
                              )
                            : __(
                                  'Before a change to your account, the app asks you to confirm it’s you in this browser.',
                              )
                        : workspace?.name
                          ? __(
                                'The app will be signed in to %s, as you.',
                                workspace.name,
                            )
                          : __(
                                'The app will be signed in to the instance administration, as you.',
                            )}
                </CardDescription>
            </CardHeader>
            <CardContent className={cn('text-muted-foreground', 'text-sm')}>
                {__(
                    'Didn’t start this from a BusyPeople app or the command line? Close this page.',
                )}
                {failed === 'error' && (
                    <p className={cn('mt-3', 'text-destructive')} role="alert">
                        {__('An error occurred, please try again.')}
                    </p>
                )}
                {confirm}
            </CardContent>
            <CardFooter className={cn('flex', 'justify-center')}>
                <Button disabled={busy} onClick={() => void open()}>
                    {outOfBand ? __('Show the code') : __('Open BusyPeople')}
                </Button>
            </CardFooter>
        </Card>
    );
}

export { AppAuthorize };
