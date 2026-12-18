import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';

import { isNullOrUndefined } from '@busypeople/lib/assertions/empty';
import { describeError } from '@busypeople/lib/error/describe';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import { zUsersRecoverPostInput } from '@busypeople/server/zod/zod.gen';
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
    FormInput,
    FormRootError,
    FormSubmit,
} from '@busypeople/ui/components/form';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import type * as z from 'zod';

type Values = z.infer<typeof zUsersRecoverPostInput>;

const Recover1 = () => {
    const { __ } = useI18N();
    const { users } = useAPI();
    const { getLogger } = useLogger();
    const { workspace } = useWorkspace();
    const navigate = useNavigate();

    const form = useForm<Values>({
        defaultValues: {
            email: '',
        },
        resolver: zodResolver(zUsersRecoverPostInput),
    });

    async function onSubmit(data: Values) {
        const logger = getLogger(
            '@busypeople/app/pages/anonymous/login/recover-1:onSubmit',
        );
        try {
            await users.usersRecoverPost(data);
            logger.info('password recovery requested');
            navigate('/recover-2');
        } catch (error) {
            logger.debug(
                'password recovery request failed',
                describeError(error),
            );
            if (!setServiceErrors(form, error)) {
                form.setError('root', {
                    message: __('An error occurred, please try again.'),
                });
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
                    <CardTitle>{__('I lost my credentials')}</CardTitle>
                    <CardDescription>
                        {__(
                            "Don't panic, we will help you recover access to your account.",
                        )}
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
                                    'You are trying to recover your account access as an instance administrator. Please make sure this is what you intended.',
                                )}
                            </AlertDescription>
                        </Alert>
                    )}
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
                    </FieldGroup>
                </CardContent>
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
                        <FormSubmit size="lg">
                            {__('Send me a recovery email')}
                        </FormSubmit>
                    </Field>
                    <Link
                        className={cn(
                            'hover:underline',
                            'text-muted-foreground',
                            'text-sm',
                        )}
                        to="/login"
                    >
                        {__('Back to sign-in page')}
                    </Link>
                </CardFooter>
            </Card>
        </Form>
    );
};

export default Recover1;
