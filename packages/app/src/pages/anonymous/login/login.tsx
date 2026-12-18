import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation } from 'react-router';

import { LeftNotice } from '@busypeople/app/pages/account/left-notice';
import { isNullOrUndefined } from '@busypeople/lib/assertions/empty';
import { openedSession } from '@busypeople/lib/auth/session';
import {
    connectionIdOf,
    providerName,
    signInButtons,
    signInMethodName,
} from '@busypeople/lib/auth/sign-in';
import { describeError } from '@busypeople/lib/error/describe';
import {
    getErrorMethod,
    isAccountNotActivatedError,
    isDirectoryUnavailableError,
    isEmailDomainNotAllowedError,
    isRateLimitError,
    isSignInMethodRevokedError,
} from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import { formatNanoseconds } from '@busypeople/lib/time/duration';
import type {
    SessionsPostOutput,
    SessionsPostOutputMfa,
} from '@busypeople/server/client/api';
import { zSessionsPostInput } from '@busypeople/server/zod/zod.gen';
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
    CardFooter,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import { Field, FieldGroup } from '@busypeople/ui/components/field';
import {
    Form,
    FormCheckbox,
    FormInput,
    FormRootError,
    FormSelect,
    FormSubmit,
} from '@busypeople/ui/components/form';
import {
    MfaChallenge,
    type MfaChallengeEnd,
} from '@busypeople/ui/components/mfa-challenge';
import { SignInMethods } from '@busypeople/ui/components/sign-in-methods';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useRateLimitMessage from '@busypeople/ui/hooks/i18n/use-rate-limit-message';
import useLogger from '@busypeople/ui/hooks/logger/use';
import usePublicSettings from '@busypeople/ui/hooks/public-settings/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';

// The spec accepts any password string: an empty one is refused here; the
// email and password are optional there (a provider's code replaces them),
// required here. The device token is the browser's, not typed. The LDAP
// directory to sign in at is chosen in a list, `AUTOMATIC` sending none.
const schema = zSessionsPostInput
    .omit({ code: true, device_token: true })
    .extend({
        connection: z.string(),
        email: zSessionsPostInput.shape.email.unwrap(),
        long: z.boolean(),
        password: z.string().min(1),
    });

/**
 * No directory chosen: the server tries the workspace's LDAP directories
 * when the email is on one of its verified domains, then the account's
 * password.
 */
const AUTOMATIC = 'automatic';

type Values = z.infer<typeof schema>;

const Login = () => {
    const { __, locale } = useI18N();
    const rateLimitMessage = useRateLimitMessage();
    const { deviceToken, setToken, signOutMethod, signOutReason, storeDevice } =
        useAuth();
    const { pathname, search } = useLocation();
    const { sessions } = useAPI();
    const { getLogger } = useLogger();
    const { signIn, workspace } = useWorkspace();
    const settings = usePublicSettings();
    // How the workspace signs in, in display order. The instance's own
    // address (no workspace): its password only.
    const password = signIn?.password ?? true;
    const providers = signIn?.providers ?? [];
    const connections = signIn?.connections ?? [];
    // The LDAP directories sign in through the email and password form.
    const directories = connections.filter((c) => c.kind === 'ldap');
    const showForm = password || directories.length > 0;
    const noMethod = !showForm && !signInButtons(providers, connections).length;
    // Where to check the password, when there is a choice: the account's
    // (or, with passwords off, any directory), or one directory.
    const choices = directories.length > (password ? 0 : 1);
    // Ended by the workspace's identity provider: its name, when still
    // listed.
    const revokedConnection = connectionIdOf(signOutMethod);
    const revokedConnectionName = revokedConnection
        ? signInMethodName(signOutMethod ?? '', connections)
        : null;
    // Signing in on a page that needs it (an AI app's consent, a mail's
    // link): a provider's sign-in comes back to it.
    const returnTo = pathname === '/login' ? undefined : `${pathname}${search}`;

    // The credentials passed, a second factor asked: kept here, in memory.
    const [mfa, setMfa] = useState<null | SessionsPostOutputMfa>(null);

    const form = useForm<Values>({
        defaultValues: {
            connection: AUTOMATIC,
            email: '',
            long: false,
            password: '',
        },
        resolver: zodResolver(schema),
    });

    const longTtl = settings.get('auth.long_ttl');
    const longTtlLabel = longTtl
        ? ` (${formatNanoseconds(longTtl, locale, 'long', 'days')})`
        : '';

    // The session opened: its token, and the browser's new device token
    // (rotated at each use).
    function signedIn(res: SessionsPostOutput) {
        const opened = openedSession(res);
        if (!opened) return;
        storeDevice(res.device);
        setToken(opened.session.token);
    }

    // The second factor's challenge is over: sign in again, said why.
    function challengeEnded(reason: MfaChallengeEnd) {
        setMfa(null);
        form.setError('root', {
            message:
                reason === 'expired'
                    ? __('The verification took too long. Sign in again.')
                    : __('Too many wrong codes. Sign in again.'),
        });
    }

    async function onSubmit(data: Values) {
        const logger = getLogger(
            '@busypeople/app/pages/anonymous/login/login:onSubmit',
        );
        try {
            const res = await sessions.sessionsPost({
                connection:
                    data.connection === AUTOMATIC ? undefined : data.connection,
                // A browser trusted here skips the second factor.
                device_token: deviceToken(),
                email: data.email,
                long: data.long,
                password: data.password,
            });
            if (res.data.mfa) {
                logger.info('second factor asked', {
                    factors: res.data.mfa.factors,
                });
                setMfa(res.data.mfa);
                return;
            }
            logger.info('signed in', { long: data.long });
            signedIn(res.data);
        } catch (error) {
            logger.debug('sign in failed', describeError(error));
            // The right credentials, but an email the workspace no longer
            // accepts.
            if (isEmailDomainNotAllowedError(error)) {
                form.setError('root', {
                    message: __(
                        'Your email address is not in a domain this workspace allows.',
                    ),
                });
                return;
            }
            // The workspace signs its members in with its identity
            // providers only, or no longer with that directory.
            if (isSignInMethodRevokedError(error)) {
                const method = getErrorMethod(error);
                const name = connectionIdOf(method)
                    ? signInMethodName(method ?? '', connections)
                    : null;
                form.setError('root', {
                    message:
                        method === 'password'
                            ? __(
                                  'This workspace signs you in with its identity provider.',
                              )
                            : name
                              ? __(
                                    '%s is no longer available: sign in another way.',
                                    name,
                                )
                              : __(
                                    'This sign-in method is no longer available: sign in another way.',
                                ),
                });
                return;
            }
            if (isRateLimitError(error)) {
                form.setError('root', { message: rateLimitMessage(error) });
                return;
            }
            // An invited account, its invitation not accepted yet.
            if (isAccountNotActivatedError(error)) {
                form.setError('root', {
                    message: __(
                        'Your account isn’t activated yet. Check your email: open the link in your invitation to activate it first.',
                    ),
                });
                return;
            }
            if (isDirectoryUnavailableError(error)) {
                form.setError('root', {
                    message: __(
                        'Your organization’s directory cannot be reached, try again later.',
                    ),
                });
                return;
            }
            if (!setServiceErrors(form, error)) {
                form.setError('root', {
                    message: __('An error occurred, please try again.'),
                });
            }
        }
    }

    if (mfa) {
        return (
            <Card className={cn('max-w-xl', 'w-full')}>
                <CardHeader>
                    <CardTitle>{__('Two-step verification')}</CardTitle>
                    <CardDescription>
                        {__('Confirm it is you to finish signing in.')}
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <MfaChallenge
                        mfa={mfa}
                        onCancel={() => setMfa(null)}
                        onEnd={challengeEnded}
                        onSignedIn={signedIn}
                    />
                </CardContent>
            </Card>
        );
    }

    return (
        <Form
            className={cn('max-w-xl', 'w-full')}
            form={form}
            onSubmit={onSubmit}
        >
            {/* Sent here from a workspace they can no longer use. */}
            <LeftNotice className={cn('mb-4')} />
            <Card>
                <CardHeader>
                    <CardTitle>{__('Welcome back')}</CardTitle>
                    <CardDescription>
                        {__('You need to sign in to use this application.')}
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    {isNullOrUndefined(workspace) && (
                        <Alert className={cn('mb-4')} variant="warning">
                            <AlertTitle>
                                {__('Instance administration')}
                            </AlertTitle>
                            <AlertDescription>
                                {__(
                                    'You are signing in as instance administrator, please make sure that is what you intended to do.',
                                )}
                            </AlertDescription>
                        </Alert>
                    )}
                    {/* The server ended the last session: why. */}
                    {signOutReason === 'email_domain_not_allowed' && (
                        <Alert className={cn('mb-4')} variant="destructive">
                            <AlertDescription>
                                {__(
                                    'Your email address is not in a domain this workspace allows.',
                                )}
                            </AlertDescription>
                        </Alert>
                    )}
                    {signOutReason === 'mfa_required' && (
                        <Alert className={cn('mb-4')} variant="destructive">
                            <AlertDescription>
                                {__(
                                    'Sign in again with your second factor to continue.',
                                )}
                            </AlertDescription>
                        </Alert>
                    )}
                    {signOutReason === 'sign_in_method_revoked' && (
                        <Alert className={cn('mb-4')} variant="destructive">
                            <AlertDescription>
                                {signOutMethod === 'password'
                                    ? __(
                                          'This workspace no longer allows signing in with a password: sign in another way.',
                                      )
                                    : revokedConnection
                                      ? revokedConnectionName
                                          ? __(
                                                '%s no longer lets you in. Sign in again.',
                                                revokedConnectionName,
                                            )
                                          : __(
                                                'The workspace’s identity provider no longer lets you in. Sign in again.',
                                            )
                                      : signOutMethod
                                        ? __(
                                              'This workspace no longer allows signing in with %s: sign in another way.',
                                              providerName(signOutMethod),
                                          )
                                        : __(
                                              'This workspace no longer allows the way you signed in: sign in another way.',
                                          )}
                            </AlertDescription>
                        </Alert>
                    )}
                    {/* The session ended: signed out from elsewhere, by
                        an admin, with a password change, or the account
                        was deactivated. */}
                    {signOutReason === 'ended_elsewhere' && (
                        <Alert className={cn('mb-4')} variant="destructive">
                            <AlertDescription>
                                {__('You were signed out from another device.')}
                            </AlertDescription>
                        </Alert>
                    )}
                    {(signOutReason === 'password_changed' ||
                        signOutReason === 'password_reset') && (
                        <Alert className={cn('mb-4')} variant="destructive">
                            <AlertDescription>
                                {__(
                                    'Your password was changed. Sign in with the new one.',
                                )}
                            </AlertDescription>
                        </Alert>
                    )}
                    {signOutReason === 'ended_by_admin' && (
                        <Alert className={cn('mb-4')} variant="destructive">
                            <AlertDescription>
                                {__('An administrator signed you out.')}
                            </AlertDescription>
                        </Alert>
                    )}
                    {signOutReason === 'account_deactivated' && (
                        <Alert className={cn('mb-4')} variant="destructive">
                            <AlertDescription>
                                {__(
                                    'Your account was deactivated. Contact your administrator.',
                                )}
                            </AlertDescription>
                        </Alert>
                    )}
                    {signOutReason === 'expired' && (
                        <Alert className={cn('mb-4')} variant="destructive">
                            <AlertDescription>
                                {__('Your session expired.')}
                            </AlertDescription>
                        </Alert>
                    )}
                    {noMethod && (
                        <Alert variant="warning">
                            <AlertDescription>
                                {__(
                                    'This workspace offers no way to sign in yet. Ask its administrators.',
                                )}
                            </AlertDescription>
                        </Alert>
                    )}
                    {showForm && (
                        <FieldGroup>
                            <FormRootError />
                            <FormInput
                                autoComplete="email"
                                control={form.control}
                                label={__('Email')}
                                name="email"
                                required
                                type="email"
                            />
                            <FormInput
                                autoComplete="current-password"
                                control={form.control}
                                label={__('Password')}
                                name="password"
                                required
                                type="password"
                            />
                            {choices && (
                                <FormSelect
                                    control={form.control}
                                    label={__('Sign in with')}
                                    name="connection"
                                    options={[
                                        {
                                            label: password
                                                ? __('Account password')
                                                : __('Automatic'),
                                            value: AUTOMATIC,
                                        },
                                        ...directories.map((d) => ({
                                            label: d.name,
                                            value: d.id,
                                        })),
                                    ]}
                                />
                            )}
                            <FormCheckbox
                                control={form.control}
                                label={`${__('Keep me signed in')}${longTtlLabel}`}
                                labelClassName={cn('font-normal')}
                                name="long"
                            />
                        </FieldGroup>
                    )}
                    <SignInMethods
                        className={cn(showForm && 'mt-6')}
                        connections={connections}
                        providers={providers}
                        returnTo={returnTo}
                    />
                </CardContent>
                {showForm && (
                    <CardFooter className={cn('flex-col', 'gap-4')}>
                        <Field
                            className={cn(
                                'flex',
                                'gap-2',
                                'items-center',
                                'justify-center',
                            )}
                            orientation="horizontal"
                        >
                            <Button
                                size="lg"
                                type="button"
                                variant="outline"
                                onClick={() => form.reset()}
                            >
                                {__('Cancel')}
                            </Button>
                            <FormSubmit size="lg">{__('Sign in')}</FormSubmit>
                        </Field>
                        {password &&
                            settings.get('mailing.enabled') === 'true' && (
                                <Link
                                    className={cn(
                                        'hover:underline',
                                        'text-muted-foreground',
                                        'text-sm',
                                    )}
                                    to="/recover-1"
                                >
                                    {__('I lost my credentials')}
                                </Link>
                            )}
                    </CardFooter>
                )}
            </Card>
        </Form>
    );
};

export default Login;
