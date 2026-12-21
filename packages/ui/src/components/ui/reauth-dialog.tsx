import * as React from 'react';
import { useForm } from 'react-hook-form';

import {
    connectionIdOf,
    connectionKindOf,
    connectionMethod,
    identityMethod,
} from '@busypeople/lib/auth/sign-in';
import { describeError } from '@busypeople/lib/error/describe';
import {
    isBadAuthenticationError,
    isDirectoryUnavailableError,
    isMfaInvalidError,
    isMfaNotSetUpError,
    isRateLimitError,
} from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import {
    type ReauthCodeValues,
    reauthCodeSchema,
    type ReauthPasswordValues,
    reauthPasswordSchema,
} from '@busypeople/lib/mfa/forms';
import {
    getAssertion,
    isWebAuthnSupported,
} from '@busypeople/lib/webauthn/ceremony';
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
import { FieldSeparator } from '@busypeople/ui/components/field';
import {
    Form,
    FormField,
    FormInput,
    FormRootError,
    FormSubmit,
} from '@busypeople/ui/components/form';
import { Input } from '@busypeople/ui/components/input';
import { ProviderLogo } from '@busypeople/ui/components/provider-logo';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useProviderStart from '@busypeople/ui/hooks/auth/use-provider-start';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useRateLimitMessage from '@busypeople/ui/hooks/i18n/use-rate-limit-message';
import useLogger from '@busypeople/ui/hooks/logger/use';
import usePageLocation from '@busypeople/ui/hooks/page-location/use';
import useTransport from '@busypeople/ui/hooks/transport/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { ExternalLink, KeyRound } from 'lucide-react';

/** How the user confirms it is them. */
type Method = 'password' | 'totp' | 'webauthn';

interface IReauthDialogProps {
    /** Confirmed: the action asked for can run again. */
    onConfirmed: () => void;
    onOpenChange: (open: boolean) => void;
    open: boolean;
}

const LOGGER = '@busypeople/ui/components/reauth-dialog';

/**
 * A linked provider the workspace offers: its id (`<kind>:<connection id>`
 * for one of the workspace's identity providers) and name.
 */
interface IReauthProvider {
    id: string;
    name: string;
}

/**
 * Asks the user to confirm it is them before a sensitive change (their
 * second factors, their linked accounts: `RecentAuthRequired`): with a
 * security key when they have one, a code of their authenticator app, or
 * their password; or with a provider linked to their account that the
 * workspace offers, or the workspace's identity provider the session was
 * opened with, which leaves the page and comes back to it (the user
 * then makes the change again). The session then counts as a recent
 * sign-in for a few minutes.
 *
 * When the platform can confirm it in the system browser
 * (`ISessionSource.reauth`: the desktop app, whose page is not on the
 * workspace's address), that comes first, and stands for security keys and
 * providers, which can't work here; the password and the authenticator
 * app stay.
 */
function ReauthDialog({ onConfirmed, onOpenChange, open }: IReauthDialogProps) {
    const { __, __p } = useI18N();
    const { session, user } = useAuth();
    // Opened with an LDAP directory: its password confirms it is them.
    const directory = connectionKindOf(session?.method) === 'ldap';
    const { users } = useAPI();
    const { getLogger } = useLogger();
    const { signIn } = useWorkspace();
    const { available: canStart } = useProviderStart();
    // The platform's session, confirmed in the system browser.
    const { session: source } = useTransport();
    const inBrowser = !!source?.reauth;
    // What the user has: read when opened.
    const [kinds, setKinds] = React.useState<null | string[]>(null);
    const [linked, setLinked] = React.useState<IReauthProvider[]>([]);
    const [noKey, setNoKey] = React.useState(false);
    const [method, setMethod] = React.useState<Method | null>(null);

    React.useEffect(() => {
        if (!open) return;
        let cancelled = false;
        users
            .usersMeMfaGet()
            .then((res) => {
                if (!cancelled) {
                    setKinds(res.data.factors.map((f) => f.kind));
                }
            })
            .catch((err: unknown) => {
                getLogger(LOGGER).debug(
                    'could not read the second factors',
                    describeError(err),
                );
                if (!cancelled) setKinds([]);
            });
        // The providers linked to the account that the workspace offers:
        // its social providers and its own identity providers (those with
        // a start URL).
        const offered: IReauthProvider[] = [
            ...(signIn?.providers ?? []).map((p) => ({
                id: p.id,
                name: p.name,
            })),
            ...(signIn?.connections ?? [])
                .filter((c) => c.start_url)
                .map((c) => ({
                    id: connectionMethod(c.kind, c.id),
                    name: c.name,
                })),
        ];
        // Signed in with one of the workspace's identity providers: it is
        // linked, offered even when the list cannot be read.
        const sessionConnection = connectionIdOf(session?.method)
            ? offered.filter((p) => p.id === session?.method)
            : [];
        if (canStart && offered.length && !inBrowser) {
            setLinked(sessionConnection);
            users
                .usersMeIdentitiesGet()
                .then((res) => {
                    if (cancelled) return;
                    const ids = new Set(res.data.list.map(identityMethod));
                    setLinked(
                        offered.filter(
                            (p) =>
                                ids.has(p.id) ||
                                sessionConnection.some((s) => s.id === p.id),
                        ),
                    );
                })
                .catch((err: unknown) => {
                    getLogger(LOGGER).debug(
                        'could not read the linked accounts',
                        describeError(err),
                    );
                });
        }
        return () => {
            cancelled = true;
        };
    }, [canStart, getLogger, inBrowser, open, session?.method, signIn, users]);

    const methods = (
        [
            kinds?.includes('webauthn') &&
            !noKey &&
            !inBrowser &&
            isWebAuthnSupported()
                ? 'webauthn'
                : null,
            kinds?.includes('totp') ? 'totp' : null,
            user?.password !== false || directory ? 'password' : null,
        ] as const
    ).filter((m): m is Method => m !== null);
    const current = method && methods.includes(method) ? method : methods[0];

    const close = (next: boolean) => {
        if (!next) {
            setMethod(null);
            setKinds(null);
            setLinked([]);
            setNoKey(false);
        }
        onOpenChange(next);
    };
    // Said first: closing then is not a cancel.
    const confirmed = () => {
        onConfirmed();
        close(false);
    };

    return (
        <Dialog open={open} onOpenChange={close}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{__('Confirm it is you')}</DialogTitle>
                    <DialogDescription>
                        {__('This change needs a recent sign-in.')}
                    </DialogDescription>
                </DialogHeader>
                {source?.reauth && (
                    <BrowserStep
                        reauth={() => source.reauth?.() ?? Promise.resolve()}
                        onConfirmed={confirmed}
                    />
                )}
                {inBrowser && kinds !== null && current && (
                    <FieldSeparator>{__p('alternative', 'or')}</FieldSeparator>
                )}
                {kinds === null ? (
                    inBrowser ? null : (
                        <p className={cn('text-muted-foreground', 'text-sm')}>
                            {__('Loading…')}
                        </p>
                    )
                ) : current === 'webauthn' ? (
                    <KeyStep
                        onConfirmed={confirmed}
                        onNoKey={() => setNoKey(true)}
                    />
                ) : current === 'totp' ? (
                    <CodeStep onConfirmed={confirmed} />
                ) : current === 'password' ? (
                    <PasswordStep
                        directory={directory}
                        onConfirmed={confirmed}
                    />
                ) : linked.length || inBrowser ? null : (
                    <Alert variant="destructive">
                        <AlertDescription>
                            {__(
                                'There is no way to confirm it is you here. Sign out, then sign in again.',
                            )}
                        </AlertDescription>
                    </Alert>
                )}
                {kinds !== null && linked.length > 0 && (
                    <ProviderStep providers={linked} />
                )}
                {methods.length > 1 && current && (
                    <div className={cn('flex', 'flex-col', 'items-center')}>
                        {methods
                            .filter((m) => m !== current)
                            .map((m) => (
                                <Button
                                    key={m}
                                    size="sm"
                                    type="button"
                                    variant="link"
                                    onClick={() => setMethod(m)}
                                >
                                    {m === 'webauthn'
                                        ? __('Use your security key instead')
                                        : m === 'totp'
                                          ? __(
                                                'Use your authenticator app instead',
                                            )
                                          : __('Use your password instead')}
                                </Button>
                            ))}
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}

/**
 * In the system browser (`ISessionSource.reauth`), with every method it
 * has: security keys, passkeys, providers, the authenticator app, the
 * password. Done once the app's session is confirmed.
 */
function BrowserStep({
    onConfirmed,
    reauth,
}: {
    onConfirmed: () => void;
    reauth: () => Promise<void>;
}) {
    const { __ } = useI18N();
    const { getLogger } = useLogger();
    const [busy, setBusy] = React.useState(false);
    const [error, setError] = React.useState<null | string>(null);
    // Closed meanwhile: what the browser says comes too late.
    const alive = React.useRef(true);
    React.useEffect(() => {
        alive.current = true;
        return () => {
            alive.current = false;
        };
    }, []);

    const run = async () => {
        setBusy(true);
        setError(null);
        try {
            await reauth();
            if (alive.current) onConfirmed();
        } catch (err) {
            getLogger(LOGGER).debug(
                'browser confirmation failed',
                describeError(err),
            );
            if (!alive.current) return;
            setError(
                __('It could not be confirmed in your browser. Try again.'),
            );
        } finally {
            if (alive.current) setBusy(false);
        }
    };

    return (
        <div className={cn('flex', 'flex-col', 'gap-2')}>
            {error && (
                <Alert variant="destructive">
                    <AlertDescription>{error}</AlertDescription>
                </Alert>
            )}
            <Button disabled={busy} type="button" onClick={() => void run()}>
                <ExternalLink />
                {__('Confirm in your browser')}
            </Button>
            <p
                className={cn(
                    'text-center',
                    'text-muted-foreground',
                    'text-xs',
                )}
            >
                {busy
                    ? __('Waiting for your browser…')
                    : __(
                          'With your security key, a passkey or a linked account.',
                      )}
            </p>
        </div>
    );
}

/**
 * With a provider linked to the account: its sign-in, then back here (the
 * current page), the change to make again.
 */
function ProviderStep({ providers }: { providers: IReauthProvider[] }) {
    const { __ } = useI18N();
    const { getLogger } = useLogger();
    const { start } = useProviderStart();
    const { pathname, search } = usePageLocation();
    const [busy, setBusy] = React.useState(false);
    const [error, setError] = React.useState<null | string>(null);

    const go = async (provider: IReauthProvider) => {
        setBusy(true);
        setError(null);
        try {
            await start(provider.id, 'reauth', `${pathname}${search}`);
        } catch (err) {
            getLogger(LOGGER).debug(
                'provider confirmation could not start',
                describeError(err),
            );
            setError(__('%s could not be used. Try again.', provider.name));
            setBusy(false);
        }
    };

    return (
        <div className={cn('flex', 'flex-col', 'gap-2')}>
            {error && (
                <Alert variant="destructive">
                    <AlertDescription>{error}</AlertDescription>
                </Alert>
            )}
            {providers.map((p) => (
                <Button
                    disabled={busy}
                    key={p.id}
                    type="button"
                    variant="outline"
                    onClick={() => void go(p)}
                >
                    <ProviderLogo provider={p.id} />
                    {__('Confirm with %s', p.name)}
                </Button>
            ))}
        </div>
    );
}

/** With a security key: the browser signs the server's challenge. */
function KeyStep({
    onConfirmed,
    onNoKey,
}: {
    onConfirmed: () => void;
    onNoKey: () => void;
}) {
    const { __ } = useI18N();
    const { sessions } = useAPI();
    const { getLogger } = useLogger();
    const [busy, setBusy] = React.useState(false);
    const [error, setError] = React.useState<null | string>(null);

    const run = async () => {
        setBusy(true);
        setError(null);
        try {
            const options = await sessions.sessionsReauthOptionsPost();
            const assertion = await getAssertion(options.data.options);
            // Closed the browser's dialog: nothing to say.
            if (!assertion) return;
            await sessions.sessionsReauthPost({
                assertion,
                ceremony: options.data.ceremony,
            });
            onConfirmed();
        } catch (err) {
            getLogger(LOGGER).debug(
                'security key confirmation failed',
                describeError(err),
            );
            if (isMfaNotSetUpError(err)) {
                // No key after all: the other ways stay.
                onNoKey();
            } else if (isMfaInvalidError(err)) {
                setError(
                    __(
                        'Your security key was refused, or it took too long. Try again.',
                    ),
                );
            } else {
                setError(__('Your security key could not be used. Try again.'));
            }
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className={cn('flex', 'flex-col', 'gap-3')}>
            {error && (
                <Alert variant="destructive">
                    <AlertDescription>{error}</AlertDescription>
                </Alert>
            )}
            <Button disabled={busy} type="button" onClick={() => void run()}>
                <KeyRound />
                {__('Use your security key')}
            </Button>
        </div>
    );
}

/** With a code of the user's authenticator app. */
function CodeStep({ onConfirmed }: { onConfirmed: () => void }) {
    const { __ } = useI18N();
    const { sessions } = useAPI();
    const { getLogger } = useLogger();
    const form = useForm<ReauthCodeValues>({
        defaultValues: { code: '' },
        resolver: zodResolver(reauthCodeSchema),
    });

    const onSubmit = async (values: ReauthCodeValues) => {
        try {
            await sessions.sessionsReauthPost({ code: values.code });
            onConfirmed();
        } catch (err) {
            getLogger(LOGGER).debug(
                'code confirmation failed',
                describeError(err),
            );
            if (isMfaInvalidError(err)) {
                form.setError('code', { message: __('This code is wrong.') });
            } else if (!setServiceErrors(form, err)) {
                form.setError('root', {
                    message: __('An error occurred, please try again.'),
                });
            }
        }
    };

    return (
        <Form
            className={cn('flex', 'flex-col', 'gap-4')}
            form={form}
            onSubmit={onSubmit}
        >
            <FormRootError />
            <FormField
                control={form.control}
                label={__('Authentication code')}
                name="code"
                required
            >
                {({ field, id, invalid }) => (
                    <Input
                        aria-invalid={invalid}
                        autoComplete="one-time-code"
                        autoFocus
                        id={id}
                        inputMode="numeric"
                        name={field.name}
                        ref={field.ref}
                        value={field.value}
                        onBlur={field.onBlur}
                        onChange={(e) => field.onChange(e.target.value)}
                    />
                )}
            </FormField>
            <DialogFooter>
                <FormSubmit>{__('Confirm')}</FormSubmit>
            </DialogFooter>
        </Form>
    );
}

/**
 * With the user's password: their directory's for a session opened with
 * an LDAP directory.
 */
function PasswordStep({
    directory,
    onConfirmed,
}: {
    directory: boolean;
    onConfirmed: () => void;
}) {
    const { __ } = useI18N();
    const rateLimitMessage = useRateLimitMessage();
    const { sessions } = useAPI();
    const { getLogger } = useLogger();
    const form = useForm<ReauthPasswordValues>({
        defaultValues: { password: '' },
        resolver: zodResolver(reauthPasswordSchema),
    });

    const onSubmit = async (values: ReauthPasswordValues) => {
        try {
            await sessions.sessionsReauthPost({ password: values.password });
            onConfirmed();
        } catch (err) {
            getLogger(LOGGER).debug(
                'password confirmation failed',
                describeError(err),
            );
            if (isBadAuthenticationError(err)) {
                form.setError('password', {
                    message: __('This password is wrong.'),
                });
            } else if (isRateLimitError(err)) {
                form.setError('root', { message: rateLimitMessage(err) });
            } else if (isDirectoryUnavailableError(err)) {
                form.setError('root', {
                    message: __(
                        'Your organization’s directory cannot be reached, try again later.',
                    ),
                });
            } else if (!setServiceErrors(form, err)) {
                form.setError('root', {
                    message: __('An error occurred, please try again.'),
                });
            }
        }
    };

    return (
        <Form
            className={cn('flex', 'flex-col', 'gap-4')}
            form={form}
            onSubmit={onSubmit}
        >
            <FormRootError />
            <FormInput
                autoComplete="current-password"
                control={form.control}
                label={
                    directory ? __('Your directory password') : __('Password')
                }
                name="password"
                required
                type="password"
            />
            <DialogFooter>
                <FormSubmit>{__('Confirm')}</FormSubmit>
            </DialogFooter>
        </Form>
    );
}

export { ReauthDialog, type IReauthDialogProps };
