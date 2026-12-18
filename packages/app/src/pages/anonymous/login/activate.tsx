import React from 'react';
import { useForm } from 'react-hook-form';
import { useParams } from 'react-router';

import { NewPasswordField } from '@busypeople/app/pages/anonymous/login/new-password-field';
import { useLinkLocale } from '@busypeople/app/pages/anonymous/login/use-link-locale';
import { describeError } from '@busypeople/lib/error/describe';
import { getServiceErrorCode } from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import { ResterrorsErrorTypeEnum } from '@busypeople/server/client/api';
import { zUsersActivatePatchInput } from '@busypeople/server/zod/zod.gen';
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
    FormInput,
    FormRootError,
    FormSubmit,
} from '@busypeople/ui/components/form';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';

/**
 * Where someone invited to a workspace chooses their password, from the
 * link of their invitation (`/activate/:token`). Opened from a mail, often
 * without any session: once the password is set, the answer signs them in,
 * and the app opens the workspace (`/`). Only a password activates it: the
 * workspace's providers sign in once it is active.
 */
const Activate = () => {
    // Opened from a mail: in the recipient's language.
    useLinkLocale();
    const { __ } = useI18N();
    const { token } = useParams<{ token: string }>();
    const { users } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const { setToken } = useAuth();

    const schema = React.useMemo(
        () =>
            z
                .object({
                    password: zUsersActivatePatchInput.shape.password.min(1),
                    password_confirmation: z.string().min(1),
                })
                .refine((v) => v.password === v.password_confirmation, {
                    message: __('Passwords do not match.'),
                    path: ['password_confirmation'],
                }),
        [__],
    );
    type Values = z.infer<typeof schema>;

    const form = useForm<Values>({
        defaultValues: { password: '', password_confirmation: '' },
        resolver: zodResolver(schema),
    });

    async function onSubmit(data: Values) {
        const logger = getLogger(
            '@busypeople/app/pages/anonymous/login/activate:onSubmit',
        );
        try {
            // The workspace: the session is for it, and the confirmation
            // email links to it.
            const res = await users.usersActivatePatch(
                { password: data.password, token: token ?? '' },
                workspace?.id,
            );
            logger.info('account activated, signed in');
            // Signed in: the workspace's routes take over.
            setToken(res.data.session.token);
        } catch (error) {
            logger.debug('account activation failed', describeError(error));
            switch (getServiceErrorCode(error)) {
                case ResterrorsErrorTypeEnum.ExpiredOtt:
                    form.setError('root', {
                        message: __(
                            'This invitation link has expired or was already used. Ask a workspace admin to resend your invitation.',
                        ),
                    });
                    break;
                case ResterrorsErrorTypeEnum.BadAuthentication:
                    form.setError('root', {
                        message: __(
                            'This invitation link isn’t valid. Check that you opened it whole, or ask a workspace admin to resend your invitation.',
                        ),
                    });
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
                    <CardTitle>{__('Choose your password')}</CardTitle>
                    <CardDescription>
                        {workspace
                            ? __(
                                  'You were invited to %s on BusyPeople. Choose the password you’ll sign in with.',
                                  workspace.name,
                              )
                            : __(
                                  'You were invited to BusyPeople. Choose the password you’ll sign in with.',
                              )}
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <FieldGroup>
                        <FormRootError />
                        <NewPasswordField
                            debounceName="activate-password"
                            form={form}
                            label={__('Password')}
                        />
                        <FormInput
                            autoComplete="new-password"
                            control={form.control}
                            label={__('Confirm password')}
                            name="password_confirmation"
                            required
                            type="password"
                        />
                    </FieldGroup>
                </CardContent>
                <CardFooter>
                    <FormSubmit size="lg">{__('Set my password')}</FormSubmit>
                </CardFooter>
            </Card>
        </Form>
    );
};

export default Activate;
