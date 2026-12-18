import React from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router';

import { NewPasswordField } from '@busypeople/app/pages/anonymous/login/new-password-field';
import { useLinkLocale } from '@busypeople/app/pages/anonymous/login/use-link-locale';
import {
    PASSWORD_MIN_LENGTH_SETTING,
    passwordMinLength,
    recoverPasswordSchema,
    type RecoverPasswordValues,
} from '@busypeople/app/pages/common/password-schema';
import { isNullOrUndefinedOrEmptyString } from '@busypeople/lib/assertions/empty';
import { describeError } from '@busypeople/lib/error/describe';
import { getServiceErrorCode } from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import { ResterrorsErrorTypeEnum } from '@busypeople/server/client/api';
import {
    Card,
    CardContent,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import { FieldGroup } from '@busypeople/ui/components/field';
import {
    Form,
    FormCheckbox,
    FormInput,
    FormRootError,
    FormSubmit,
} from '@busypeople/ui/components/form';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useRateLimitMessage from '@busypeople/ui/hooks/i18n/use-rate-limit-message';
import useLogger from '@busypeople/ui/hooks/logger/use';
import usePublicSettings from '@busypeople/ui/hooks/public-settings/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';

const Recover3 = () => {
    // Opened from a mail: in the recipient's language.
    useLinkLocale();
    const { __, __n } = useI18N();
    const rateLimitMessage = useRateLimitMessage();
    const { get } = usePublicSettings();
    const minLength = passwordMinLength(get(PASSWORD_MIN_LENGTH_SETTING));
    const { token } = useParams<{ token: string }>();
    const { users } = useAPI();
    const { getLogger } = useLogger();
    const navigate = useNavigate();

    const [expired, setExpired] = React.useState(false);

    const schema = React.useMemo(
        () => recoverPasswordSchema(minLength, __('Passwords do not match.')),
        [__, minLength],
    );

    const form = useForm<RecoverPasswordValues>({
        defaultValues: {
            password: '',
            password_confirmation: '',
            // Signed out by default: the password may have been stolen.
            sign_out_other_sessions: true,
        },
        resolver: zodResolver(schema),
    });

    async function onSubmit(data: RecoverPasswordValues) {
        if (isNullOrUndefinedOrEmptyString(token)) {
            form.setError('root', {
                message: __('One-time token is missing.'),
            });
            return;
        }

        const logger = getLogger(
            '@busypeople/app/pages/anonymous/login/recover-3:onSubmit',
        );
        try {
            await users.usersRecoverPatch({
                password: data.password,
                sign_out_other_sessions: data.sign_out_other_sessions,
                token,
            });
            logger.info('password reset');
            navigate('/recover-4');
        } catch (error) {
            logger.debug('password reset failed', describeError(error));
            switch (getServiceErrorCode(error)) {
                case ResterrorsErrorTypeEnum.ExpiredOtt:
                    setExpired(true);
                    form.setError('root', {
                        message: __(
                            'This recovery link has expired or has already been used. Please request a new one.',
                        ),
                    });
                    break;
                case ResterrorsErrorTypeEnum.RateLimit:
                    form.setError('root', { message: rateLimitMessage(error) });
                    break;
                default:
                    // A refused password is a field error on `password`.
                    if (!setServiceErrors(form, error)) {
                        form.setError('root', {
                            message: __('An error occurred, please try again.'),
                        });
                    }
            }
        }
    }

    return (
        <Form
            className={cn('max-w-xl', 'w-full')}
            form={form}
            onSubmit={onSubmit}
        >
            <Card>
                <CardHeader>
                    <CardTitle>{__('Reset your password')}</CardTitle>
                    <CardDescription>
                        {__('Enter your new password below.')}
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <FieldGroup>
                        <FormRootError />
                        <NewPasswordField
                            debounceName="recover-3-password"
                            description={
                                minLength > 1
                                    ? __n(
                                          'At least %d character.',
                                          'At least %d characters.',
                                          minLength,
                                          minLength,
                                      )
                                    : undefined
                            }
                            form={form}
                            label={__('New password')}
                        />
                        <FormInput
                            autoComplete="new-password"
                            control={form.control}
                            label={__('Confirm new password')}
                            name="password_confirmation"
                            required
                            type="password"
                        />
                        <FormCheckbox
                            control={form.control}
                            description={__(
                                'Recommended if someone else may know your password.',
                            )}
                            label={__('Sign out my other sessions')}
                            labelClassName={cn('font-normal')}
                            name="sign_out_other_sessions"
                        />
                    </FieldGroup>
                </CardContent>
                <CardFooter className={cn('flex-col', 'gap-4')}>
                    <FormSubmit size="lg">{__('Reset password')}</FormSubmit>
                    {expired && (
                        <Link
                            className={cn(
                                'hover:underline',
                                'text-muted-foreground',
                                'text-sm',
                            )}
                            to="/recover-1"
                        >
                            {__('Request a new recovery link')}
                        </Link>
                    )}
                </CardFooter>
            </Card>
        </Form>
    );
};

export default Recover3;
