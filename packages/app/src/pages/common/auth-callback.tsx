import React from 'react';
import { useNavigate, useSearchParams } from 'react-router';

import usePlatform from '@busypeople/app/platform/use';
import { openedSession } from '@busypeople/lib/auth/session';
import {
    parseSignInCallback,
    signInMethodName,
    type ISignInCallback,
} from '@busypeople/lib/auth/sign-in';
import { describeError } from '@busypeople/lib/error/describe';
import {
    isBadAuthenticationError,
    isEmailDomainNotAllowedError,
} from '@busypeople/lib/error/service.error';
import type {
    SessionsPostOutput,
    SessionsPostOutputMfa,
} from '@busypeople/server/client/api';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import {
    MfaChallenge,
    type MfaChallengeEnd,
} from '@busypeople/ui/components/mfa-challenge';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { LoaderCircle } from 'lucide-react';

/** Where the page is at. */
type Step =
    | { kind: 'error'; message: string }
    | { kind: 'linked' }
    | { kind: 'mfa'; mfa: SessionsPostOutputMfa }
    | { kind: 'working' };

/**
 * `/auth/callback`: where a sign-in at a social provider, or at one of the
 * workspace's identity providers (`provider` is then `oidc:` or `saml:` and the
 * connection's id), comes back, with `provider`, `intent`, `return` and
 * `code` or `error`. A sign-in (or an
 * invitation's activation) trades the code for a session, its second
 * factor asked when needed; a link says the provider is linked; a
 * re-authentication confirms it was the user. Each then goes on to
 * `return`, or the app's first page.
 */
const AuthCallback = () => {
    const { __ } = useI18N();
    const [search] = useSearchParams();
    const navigate = useNavigate();
    const { sessions } = useAPI();
    const { deviceToken, session, setToken, storeDevice } = useAuth();
    const { getLogger } = useLogger();
    const { signIn } = useWorkspace();
    const { routing } = usePlatform();

    // Read once: the query does not change while the page is open.
    const [callback] = React.useState<ISignInCallback | null>(() =>
        parseSignInCallback(search),
    );
    const [step, setStep] = React.useState<Step>({ kind: 'working' });
    // The code is one-time: traded once, even when effects run twice.
    const startedRef = React.useRef(false);

    const name = React.useMemo(() => {
        if (!callback) return '';
        return (
            signIn?.providers.find((p) => p.id === callback.provider)?.name ??
            signInMethodName(callback.provider, signIn?.connections) ??
            __('your identity provider')
        );
    }, [__, callback, signIn]);

    const signedIn = !!session;
    const back = callback?.return ?? '/';
    const signInIntent =
        !callback ||
        callback.intent === 'signin' ||
        callback.intent === 'activate';

    // On to `return`: signed in already, a navigation; signing in, the URL
    // is set first, the signed-in routes then opening it.
    const goOn = React.useCallback(() => {
        navigate(back, { replace: true });
    }, [back, navigate]);

    const opened = React.useCallback(
        (res: SessionsPostOutput) => {
            const session = openedSession(res);
            if (!session) return;
            storeDevice(res.device);
            routing.replacePath(back);
            setToken(session.session.token);
        },
        [back, routing, setToken, storeDevice],
    );

    // What an `error` of the provider's answer means for the user.
    const errorMessage = React.useCallback(
        (error: string, intent: ISignInCallback['intent']) => {
            switch (error) {
                case 'access_denied':
                    return __('You cancelled at %s.', name);
                case 'unknown_account':
                    return __(
                        'No account here uses this %s account. Ask a workspace admin for an invitation, or sign in with your password and link %s from your profile.',
                        name,
                        name,
                    );
                case 'account_not_activated':
                    return __(
                        'Your account isn’t activated yet. Check your email: open the link in your invitation to choose a password first. You can then sign in with %s.',
                        name,
                    );
                case 'method_not_allowed':
                    return __(
                        'This workspace doesn’t allow signing in with %s.',
                        name,
                    );
                case 'email_not_verified':
                    return __(
                        '%s didn’t confirm your email address. Sign in another way, then link %s from your profile.',
                        name,
                        name,
                    );
                case 'email_domain_not_allowed':
                    return __(
                        'Your email address is not in a domain this workspace allows.',
                    );
                case 'domain_not_verified':
                    return __(
                        'Your email is not on a domain this workspace verified for its identity provider.',
                    );
                case 'state_expired':
                    return __(
                        'This sign-in expired, was already used, or was started in another browser. Start again.',
                    );
                case 'provider_error':
                    return __(
                        '%s answered with an error. Try again in a moment.',
                        name,
                    );
                case 'identity_taken':
                    return __(
                        'This %s account is already linked to another account.',
                        name,
                    );
                case 'wrong_account':
                    return intent === 'activate'
                        ? __(
                              'This %s account isn’t the one that was invited. Sign in to %s with the invited email address.',
                              name,
                              name,
                          )
                        : __(
                              'This %s account isn’t the one linked to your account.',
                              name,
                          );
                default:
                    return __('Signing in with %s failed.', name);
            }
        },
        [__, name],
    );

    React.useEffect(() => {
        if (startedRef.current) return;
        startedRef.current = true;
        const logger = getLogger(
            '@busypeople/app/pages/common/auth-callback:effect',
        );

        if (!callback) {
            setStep({
                kind: 'error',
                message: __('This sign-in link isn’t valid.'),
            });
            return;
        }
        if (callback.error) {
            logger.info('provider sign-in refused', {
                error: callback.error,
                intent: callback.intent,
                provider: callback.provider,
            });
            setStep({
                kind: 'error',
                message: errorMessage(callback.error, callback.intent),
            });
            return;
        }

        // A link: done by the provider's answer.
        if (callback.intent === 'link') {
            setStep(
                signedIn
                    ? { kind: 'linked' }
                    : {
                          kind: 'error',
                          message: __('Your session ended. Sign in again.'),
                      },
            );
            return;
        }

        if (!callback.code) {
            setStep({
                kind: 'error',
                message: __('This sign-in link isn’t valid.'),
            });
            return;
        }
        const code = callback.code;

        if (callback.intent === 'reauth') {
            if (!signedIn) {
                setStep({
                    kind: 'error',
                    message: __('Your session ended. Sign in again.'),
                });
                return;
            }
            void (async () => {
                try {
                    await sessions.sessionsReauthPost({ signin_code: code });
                    logger.info('confirmed with a provider', {
                        provider: callback.provider,
                    });
                    goOn();
                } catch (error) {
                    logger.debug('provider confirmation failed', {
                        error: describeError(error),
                    });
                    setStep({
                        kind: 'error',
                        message: isBadAuthenticationError(error)
                            ? __(
                                  'This confirmation expired or was already used. Try again.',
                              )
                            : __('An error occurred, please try again.'),
                    });
                }
            })();
            return;
        }

        // A sign-in or an activation: already signed in (another tab), on.
        if (signedIn) {
            goOn();
            return;
        }
        void (async () => {
            try {
                const res = await sessions.sessionsPost({
                    code,
                    // A browser trusted here skips the second factor.
                    device_token: deviceToken(),
                });
                if (res.data.mfa) {
                    logger.info('second factor asked', {
                        factors: res.data.mfa.factors,
                    });
                    setStep({ kind: 'mfa', mfa: res.data.mfa });
                    return;
                }
                logger.info('signed in with a provider', {
                    intent: callback.intent,
                    provider: callback.provider,
                });
                opened(res.data);
            } catch (error) {
                logger.debug('provider sign-in failed', {
                    error: describeError(error),
                });
                setStep({
                    kind: 'error',
                    message: isBadAuthenticationError(error)
                        ? __(
                              'This sign-in expired or was already used. Sign in again.',
                          )
                        : isEmailDomainNotAllowedError(error)
                          ? __(
                                'Your email address is not in a domain this workspace allows.',
                            )
                          : __('An error occurred, please try again.'),
                });
            }
        })();
    }, [
        __,
        callback,
        deviceToken,
        errorMessage,
        getLogger,
        goOn,
        opened,
        sessions,
        signedIn,
    ]);

    // The second factor's challenge is over: sign in again, said why.
    function challengeEnded(reason: MfaChallengeEnd) {
        setStep({
            kind: 'error',
            message:
                reason === 'expired'
                    ? __('The verification took too long. Sign in again.')
                    : __('Too many wrong codes. Sign in again.'),
        });
    }

    // Back where the user can try again: the sign-in page, or the page
    // they were on.
    function retry() {
        if (signInIntent || !signedIn) {
            navigate('/login', { replace: true });
            return;
        }
        goOn();
    }

    if (step.kind === 'mfa') {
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
                        mfa={step.mfa}
                        onCancel={() => navigate('/login', { replace: true })}
                        onEnd={challengeEnded}
                        onSignedIn={opened}
                    />
                </CardContent>
            </Card>
        );
    }

    if (step.kind === 'linked') {
        return (
            <Card className={cn('max-w-xl', 'w-full')}>
                <CardHeader>
                    <CardTitle>{__('Account linked')}</CardTitle>
                    <CardDescription>
                        {__('%s is now linked to your account.', name)}
                    </CardDescription>
                </CardHeader>
                <CardFooter>
                    <Button size="lg" type="button" onClick={goOn}>
                        {__('Continue')}
                    </Button>
                </CardFooter>
            </Card>
        );
    }

    if (step.kind === 'error') {
        return (
            <Card className={cn('max-w-xl', 'w-full')}>
                <CardHeader>
                    <CardTitle>
                        {signInIntent
                            ? __('Couldn’t sign you in')
                            : callback?.intent === 'link'
                              ? __('Couldn’t link %s', name)
                              : __('Couldn’t confirm it was you')}
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    <Alert variant="destructive">
                        <AlertDescription>{step.message}</AlertDescription>
                    </Alert>
                </CardContent>
                <CardFooter>
                    <Button size="lg" type="button" onClick={retry}>
                        {signInIntent || !signedIn
                            ? __('Back to sign-in')
                            : __('Back')}
                    </Button>
                </CardFooter>
            </Card>
        );
    }

    return (
        <div
            aria-busy="true"
            className={cn('flex', 'items-center', 'justify-center', 'p-8')}
        >
            <LoaderCircle
                aria-hidden
                className={cn(
                    'animate-spin',
                    'size-6',
                    'text-muted-foreground',
                )}
            />
        </div>
    );
};

export default AuthCallback;
