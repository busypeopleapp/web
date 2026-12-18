import * as React from 'react';
import { useForm } from 'react-hook-form';

import { describeError } from '@busypeople/lib/error/describe';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import { zSessionsPatchInput } from '@busypeople/server/zod/zod.gen';
import { Form, FormField, FormRootError } from '@busypeople/ui/components/form';
import { Input } from '@busypeople/ui/components/input';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import type * as z from 'zod';

/** The longest name, as the server takes it. */
const MAX_NAME = 64;

type Values = z.infer<typeof zSessionsPatchInput>;

interface ISessionNameFormProps {
    /** The session's name now, if any. */
    name: null | string | undefined;
    /** The edit is over: saved, unchanged or cancelled. */
    onDone: (saved: boolean) => void;
}

/**
 * The current session's name being edited in place (`PATCH /sessions`):
 * Enter or leaving the field saves it, Escape gives it up. An empty name
 * removes it.
 */
export function SessionNameForm({ name, onDone }: ISessionNameFormProps) {
    const { __ } = useI18N();
    const { sessions } = useAPI();
    const { getLogger } = useLogger();
    const form = useForm<Values>({
        defaultValues: { name: name ?? '' },
        resolver: zodResolver(zSessionsPatchInput),
    });
    // Escape cancels the edit: the blur that follows must not save.
    const cancelled = React.useRef(false);

    const save = async (values: Values) => {
        if (cancelled.current) return;
        const next = values.name.trim();
        if (next === (name ?? '')) {
            onDone(false);
            return;
        }
        try {
            await sessions.sessionsPatch({ name: next });
            onDone(true);
        } catch (err) {
            getLogger('@busypeople/ui/components/session-name-form:save').debug(
                'naming the session failed',
                describeError(err),
            );
            if (!setServiceErrors(form, err)) {
                form.setError('root', {
                    message: __('The session could not be renamed.'),
                });
            }
        }
    };
    const submit = () => {
        if (cancelled.current || form.formState.isSubmitting) return;
        void form.handleSubmit(save)();
    };

    return (
        <Form
            className={cn('flex', 'flex-col', 'gap-2')}
            form={form}
            onSubmit={save}
        >
            <FormField
                control={form.control}
                label={__('Session name')}
                labelClassName={cn('sr-only')}
                name="name"
            >
                {({ field, id, invalid }) => (
                    <Input
                        {...field}
                        aria-invalid={invalid}
                        autoFocus
                        disabled={form.formState.isSubmitting}
                        id={id}
                        maxCharacters={MAX_NAME}
                        placeholder={__('Work laptop')}
                        onBlur={() => {
                            field.onBlur();
                            submit();
                        }}
                        onKeyDown={(e) => {
                            if (e.key === 'Escape') {
                                e.stopPropagation();
                                cancelled.current = true;
                                onDone(false);
                            }
                        }}
                    />
                )}
            </FormField>
            <FormRootError />
        </Form>
    );
}
