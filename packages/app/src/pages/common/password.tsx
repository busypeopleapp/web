import { useMemo } from 'react';
import { useForm } from 'react-hook-form';

import { NewPasswordField } from '@busypeople/app/pages/anonymous/login/new-password-field';
import {
    changePasswordSchema,
    type ChangePasswordValues,
    defaultChangePassword,
    PASSWORD_MIN_LENGTH_SETTING,
    passwordMinLength,
} from '@busypeople/app/pages/common/password-schema';
import { PreferencesSection } from '@busypeople/app/pages/common/preferences/section';
import { describeError } from '@busypeople/lib/error/describe';
import { isRateLimitError } from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import { FieldGroup } from '@busypeople/ui/components/field';
import {
    Form,
    FormCheckbox,
    FormInput,
    FormRootError,
    FormSubmit,
} from '@busypeople/ui/components/form';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useRecentAuth from '@busypeople/ui/hooks/auth/use-recent-auth';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useRateLimitMessage from '@busypeople/ui/hooks/i18n/use-rate-limit-message';
import useLogger from '@busypeople/ui/hooks/logger/use';
import usePublicSettings from '@busypeople/ui/hooks/public-settings/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';

/**
 * Changes the user's password, proven by the current one; the other
 * sessions are signed out unless the box is unticked. An account without
 * one (an identity provider, a directory) sets a first password instead:
 * no current one, but a recent sign-in (confirmed first when too old), then
 * the session is read again and the card becomes the change.
 */
export function PasswordSection() {
    const { __, __n } = useI18N();
    const { users } = useAPI();
    const { reload, session, user } = useAuth();
    const { dialog: reauth, run } = useRecentAuth();
    const hasPassword = Boolean(user?.password);
    const { get } = usePublicSettings();
    const { getLogger } = useLogger();
    const rateLimitMessage = useRateLimitMessage();
    const minLength = passwordMinLength(get(PASSWORD_MIN_LENGTH_SETTING));

    const schema = useMemo(
        () =>
            changePasswordSchema(
                minLength,
                __('Passwords do not match.'),
                hasPassword,
            ),
        [__, hasPassword, minLength],
    );
    const form = useForm<ChangePasswordValues>({
        defaultValues: defaultChangePassword,
        resolver: zodResolver(schema),
    });

    if (!user) return null;

    const setFirst = async (values: ChangePasswordValues) => {
        const res = await run(() =>
            users.usersMePasswordPatch({
                current_password: '',
                password: values.password,
                sign_out_other_sessions: values.sign_out_other_sessions,
            }),
        );
        // Not confirmed: the form stays as it is.
        if (!res) return;
        form.reset(defaultChangePassword);
        toast.success(__('Password added'));
        // `user.password` now true: the card becomes the change.
        await reload();
    };

    const onSubmit = async (values: ChangePasswordValues) => {
        try {
            if (!hasPassword) {
                await setFirst(values);
                return;
            }
            await users.usersMePasswordPatch({
                current_password: values.current_password,
                password: values.password,
                sign_out_other_sessions: values.sign_out_other_sessions,
            });
            form.reset(defaultChangePassword);
            toast.success(
                values.sign_out_other_sessions
                    ? __(
                          'Your password was changed, and your other sessions signed out.',
                      )
                    : __('Your password was changed.'),
            );
        } catch (err) {
            getLogger('@busypeople/app/pages/common/password:onSubmit').debug(
                'password change failed',
                describeError(err),
            );
            if (isRateLimitError(err)) {
                form.setError('root', { message: rateLimitMessage(err) });
            } else if (!setServiceErrors(form, err)) {
                // Wrong current password, refused new one: on their fields.
                form.setError('root', {
                    message: hasPassword
                        ? __('Your password could not be changed.')
                        : __('Your password could not be added.'),
                });
            }
        }
    };

    return (
        <PreferencesSection
            description={
                hasPassword
                    ? __('Change the password you sign in with.')
                    : session?.method_name
                      ? __(
                            'You sign in with %s. Add a password to also sign in with your email address.',
                            session.method_name,
                        )
                      : __(
                            'Add a password to also sign in with your email address.',
                        )
            }
            id="password"
            title={hasPassword ? __('Password') : __('Set a password')}
        >
            <Form
                className={cn('flex', 'flex-col', 'gap-4')}
                form={form}
                onSubmit={onSubmit}
            >
                <FieldGroup>
                    <FormRootError />
                    {hasPassword && (
                        <FormInput
                            autoComplete="current-password"
                            control={form.control}
                            label={__('Current password')}
                            name="current_password"
                            required
                            type="password"
                        />
                    )}
                    <NewPasswordField
                        debounceName="change-password"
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
                        label={
                            hasPassword ? __('New password') : __('Password')
                        }
                    />
                    <FormInput
                        autoComplete="new-password"
                        control={form.control}
                        label={
                            hasPassword
                                ? __('Confirm new password')
                                : __('Confirm password')
                        }
                        name="password_confirmation"
                        required
                        type="password"
                    />
                    <FormCheckbox
                        control={form.control}
                        description={__(
                            'Signs out every device signed in to your account, except this one.',
                        )}
                        label={__('Sign out my other sessions')}
                        labelClassName={cn('font-normal')}
                        name="sign_out_other_sessions"
                    />
                </FieldGroup>
                <div className={cn('flex', 'justify-end')}>
                    <FormSubmit>
                        {hasPassword
                            ? __('Change password')
                            : __('Set password')}
                    </FormSubmit>
                </div>
            </Form>
            {reauth}
        </PreferencesSection>
    );
}
