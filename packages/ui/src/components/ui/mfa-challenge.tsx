import * as React from 'react';
import { useForm, useWatch } from 'react-hook-form';

import { describeError } from '@busypeople/lib/error/describe';
import {
    getMfaAttemptsLeft,
    isMfaChallengeExpiredError,
    isMfaInvalidError,
    isMfaTooManyAttemptsError,
} from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import { type MfaCodeValues, mfaCodeSchema } from '@busypeople/lib/mfa/forms';
import {
    getAssertion,
    isWebAuthnSupported,
} from '@busypeople/lib/webauthn/ceremony';
import type {
    SessionsPostMFAInput,
    SessionsPostOutput,
    SessionsPostOutputMfa,
} from '@busypeople/server/client/api';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import {
    Form,
    FormCheckbox,
    FormField,
    FormRootError,
    FormSubmit,
} from '@busypeople/ui/components/form';
import { Input } from '@busypeople/ui/components/input';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound } from 'lucide-react';

/** How a challenge is answered here. */
type Method = 'recovery_code' | 'totp' | 'webauthn';

/** Why a challenge is over: sign in again. */
export type MfaChallengeEnd = 'expired' | 'too_many_attempts';

interface IMfaChallengeProps {
    className?: string;
    /** The `mfa` of the sign-in's answer. */
    mfa: SessionsPostOutputMfa;
    /** Back to the sign-in form. */
    onCancel: () => void;
    /** The challenge is over (expired, too many attempts): sign in again. */
    onEnd: (reason: MfaChallengeEnd) => void;
    /** Passed: the answer, with the session (and a trusted browser's token). */
    onSignedIn: (res: SessionsPostOutput) => void;
}

/**
 * A sign-in's second factor: a security key first when the user has one
 * (and the browser can use it), else a code of their authenticator app;
 * a recovery code as a last resort. Trusting the browser, when the
 * workspace allows it, and skipping, when the challenge is optional.
 */
function MfaChallenge({
    className,
    mfa,
    onCancel,
    onEnd,
    onSignedIn,
}: IMfaChallengeProps) {
    const { __, __n } = useI18N();
    const { sessions } = useAPI();
    const { getLogger } = useLogger();
    const keyOptions =
        mfa.factors.includes('webauthn') &&
        mfa.webauthn &&
        isWebAuthnSupported()
            ? mfa.webauthn
            : null;
    const methods = (
        [
            keyOptions ? 'webauthn' : null,
            mfa.factors.includes('totp') ? 'totp' : null,
            mfa.factors.includes('recovery_code') ? 'recovery_code' : null,
        ] as const
    ).filter((m): m is Method => m !== null);
    const [method, setMethod] = React.useState<Method>(methods[0] ?? 'totp');
    const [keyBusy, setKeyBusy] = React.useState(false);
    const [keyError, setKeyError] = React.useState<null | string>(null);

    const form = useForm<MfaCodeValues>({
        defaultValues: { code: '', trust_browser: false },
        resolver: zodResolver(mfaCodeSchema),
    });
    const trust = useWatch({ control: form.control, name: 'trust_browser' });

    const answer = async (input: Omit<SessionsPostMFAInput, 'challenge'>) => {
        const res = await sessions.sessionsMfaPost({
            ...input,
            challenge: mfa.challenge,
        });
        onSignedIn(res.data);
    };

    // A refusal: what is left to try, or the end of the challenge. True
    // when it was said.
    const refused = (err: unknown, wrong: string): boolean => {
        getLogger('@busypeople/ui/components/mfa-challenge').debug(
            'second factor refused',
            describeError(err),
        );
        if (isMfaChallengeExpiredError(err)) {
            onEnd('expired');
            return true;
        }
        if (isMfaTooManyAttemptsError(err)) {
            onEnd('too_many_attempts');
            return true;
        }
        if (!isMfaInvalidError(err)) return false;
        const left = getMfaAttemptsLeft(err);
        const message =
            left === null
                ? wrong
                : left === 0
                  ? `${wrong} ${__('No attempts left.')}`
                  : `${wrong} ${__n('%d attempt left.', '%d attempts left.', left, left)}`;
        if (method === 'webauthn') setKeyError(message);
        else form.setError('code', { message });
        return true;
    };

    const signWithKey = async () => {
        if (!keyOptions) return;
        setKeyBusy(true);
        setKeyError(null);
        try {
            const assertion = await getAssertion(keyOptions);
            // Closed the browser's dialog: nothing to say.
            if (!assertion) return;
            await answer({
                assertion,
                factor: 'webauthn',
                trust_browser: trust,
            });
        } catch (err) {
            if (!refused(err, __('Your security key was refused.'))) {
                setKeyError(
                    __('Your security key could not be used. Try again.'),
                );
            }
        } finally {
            setKeyBusy(false);
        }
    };

    const onSubmit = async (values: MfaCodeValues) => {
        try {
            await answer({
                code: values.code,
                factor: method === 'recovery_code' ? 'recovery_code' : 'totp',
                trust_browser: values.trust_browser,
            });
        } catch (err) {
            if (
                !refused(
                    err,
                    method === 'recovery_code'
                        ? __('This recovery code is wrong or already used.')
                        : __('This code is wrong.'),
                ) &&
                !setServiceErrors(form, err)
            ) {
                form.setError('root', {
                    message: __('An error occurred, please try again.'),
                });
            }
        }
    };

    const skip = async () => {
        try {
            await answer({ factor: 'skip' });
        } catch (err) {
            if (!refused(err, '') && !setServiceErrors(form, err)) {
                form.setError('root', {
                    message: __('An error occurred, please try again.'),
                });
            }
        }
    };

    const switchTo = (next: Method) => {
        setMethod(next);
        setKeyError(null);
        form.clearErrors();
        form.setValue('code', '');
    };

    const others = methods.filter((m) => m !== method);

    return (
        <Form
            className={cn('flex', 'flex-col', 'gap-4', className)}
            form={form}
            onSubmit={onSubmit}
        >
            <p className={cn('text-muted-foreground', 'text-sm')}>
                {method === 'webauthn'
                    ? __(
                          'Use your security key or passkey to confirm it is you.',
                      )
                    : method === 'totp'
                      ? __('Enter the code your authenticator app shows.')
                      : __(
                            'Enter one of your recovery codes. Each one works once.',
                        )}
            </p>
            <FormRootError />
            {method === 'webauthn' ? (
                <>
                    {keyError && (
                        <Alert variant="destructive">
                            <AlertDescription>{keyError}</AlertDescription>
                        </Alert>
                    )}
                    <Button
                        disabled={keyBusy}
                        size="lg"
                        type="button"
                        onClick={() => void signWithKey()}
                    >
                        <KeyRound />
                        {__('Use your security key')}
                    </Button>
                </>
            ) : (
                <FormField
                    control={form.control}
                    label={
                        method === 'totp'
                            ? __('Authentication code')
                            : __('Recovery code')
                    }
                    name="code"
                    required
                >
                    {({ field, id, invalid }) => (
                        <Input
                            aria-invalid={invalid}
                            autoComplete="one-time-code"
                            autoFocus
                            id={id}
                            inputMode={method === 'totp' ? 'numeric' : 'text'}
                            name={field.name}
                            ref={field.ref}
                            spellCheck={false}
                            value={field.value}
                            onBlur={field.onBlur}
                            onChange={(e) => field.onChange(e.target.value)}
                        />
                    )}
                </FormField>
            )}
            {mfa.trust_days > 0 && (
                <FormCheckbox
                    control={form.control}
                    label={__n(
                        'Trust this browser for %d day',
                        'Trust this browser for %d days',
                        mfa.trust_days,
                        mfa.trust_days,
                    )}
                    labelClassName={cn('font-normal')}
                    name="trust_browser"
                />
            )}
            <div
                className={cn(
                    'flex',
                    'flex-wrap',
                    'gap-2',
                    'items-center',
                    'justify-center',
                )}
            >
                <Button
                    size="lg"
                    type="button"
                    variant="outline"
                    onClick={onCancel}
                >
                    {__('Cancel')}
                </Button>
                {method !== 'webauthn' && (
                    <FormSubmit size="lg">{__('Verify')}</FormSubmit>
                )}
            </div>
            {(others.length > 0 || mfa.optional) && (
                <div
                    className={cn(
                        'flex',
                        'flex-col',
                        'gap-1',
                        'items-center',
                        'text-sm',
                    )}
                >
                    {others.map((m) => (
                        <Button
                            key={m}
                            size="sm"
                            type="button"
                            variant="link"
                            onClick={() => switchTo(m)}
                        >
                            {m === 'webauthn'
                                ? __('Use your security key instead')
                                : m === 'totp'
                                  ? __('Use your authenticator app instead')
                                  : __('Use a recovery code')}
                        </Button>
                    ))}
                    {mfa.optional && (
                        <Button
                            size="sm"
                            type="button"
                            variant="link"
                            onClick={() => void skip()}
                        >
                            {__('Skip for now')}
                        </Button>
                    )}
                </div>
            )}
        </Form>
    );
}

export { MfaChallenge, type IMfaChallengeProps };
