import React from 'react';
import type { UseFormReturn } from 'react-hook-form';

import debounce from '@busypeople/lib/async/debounce';
import { describeError } from '@busypeople/lib/error/describe';
import { capitalize } from '@busypeople/lib/strings/utils';
import type { ValidationsScoreOutput } from '@busypeople/server/client/api';
import { FormField } from '@busypeople/ui/components/form';
import { Input } from '@busypeople/ui/components/input';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { cn } from '@busypeople/ui/lib/utils';

/** A form choosing a password, typed twice. */
export interface INewPasswordValues {
    password: string;
    password_confirmation: string;
}

function scoreMessage(
    __: (key: string) => string,
    result: ValidationsScoreOutput | null,
): string {
    if (!result?.valid) return '';
    if (result.score >= 0.9) return __('Perfect!');
    if (result.score >= 0.5) return __('Much better, but you can do more.');
    return __('Valid, but could be stronger.');
}

function scoreColor(score: number): string {
    if (score >= 0.9) return 'bg-green-500';
    if (score >= 0.75) return 'bg-yellow-500';
    if (score >= 0.5) return 'bg-orange-500';
    return 'bg-destructive';
}

/**
 * The new password of a form, checked against the server's rules as it is
 * typed: their messages on the field, and its strength as a bar.
 */
export function NewPasswordField<T extends INewPasswordValues>({
    debounceName,
    description,
    form,
    label,
}: {
    /** A name of its own for the debounced check. */
    debounceName: string;
    /** A hint under the field (its minimum length…). */
    description?: React.ReactNode;
    form: UseFormReturn<T>;
    label: string;
}) {
    const { __ } = useI18N();
    const { validations } = useAPI();
    const { getLogger } = useLogger();
    const [score, setScore] = React.useState<ValidationsScoreOutput | null>(
        null,
    );
    // The form's own fields, seen through its generic type.
    const f = form as unknown as UseFormReturn<INewPasswordValues>;

    function onPasswordChange(
        value: string,
        fieldOnChange: (value: string) => void,
    ) {
        fieldOnChange(value);
        f.clearErrors('password');
        setScore(null);

        if (value.length === 0) {
            return;
        }

        debounce(
            debounceName,
            () => {
                validations
                    .validationsPasswordPost({ password: value })
                    .then((res) => {
                        const result = res.data;
                        setScore(result);

                        if (!result.valid) {
                            const msg =
                                result.messages?.map(capitalize).join(', ') ??
                                __('Password is too weak.');
                            f.setError('password', { message: msg });
                        }
                    })
                    .catch((err: unknown) => {
                        getLogger(
                            '@busypeople/app/pages/anonymous/login/new-password-field:onPasswordChange',
                        ).debug(
                            'password strength check failed',
                            describeError(err),
                        );
                        setScore({
                            messages: [__('Unable to validate password.')],
                            score: 0,
                            valid: false,
                        });
                        f.setError('password', {
                            message: __('Unable to validate password.'),
                        });
                    });
            },
            500,
        );
    }

    const message = scoreMessage(__, score);

    return (
        <FormField
            control={f.control}
            description={description}
            label={label}
            name="password"
            required
        >
            {({ field, id, invalid, required }) => (
                <>
                    <Input
                        {...field}
                        aria-invalid={invalid}
                        autoComplete="new-password"
                        id={id}
                        required={required}
                        type="password"
                        onChange={(e) =>
                            onPasswordChange(e.target.value, field.onChange)
                        }
                    />
                    <div
                        className={cn(
                            'bg-muted',
                            'h-1.5',
                            'mt-2',
                            'overflow-hidden',
                            'rounded-full',
                            'w-full',
                        )}
                    >
                        <div
                            className={cn(
                                'h-full',
                                'rounded-full',
                                'transition-all',
                                score?.valid
                                    ? scoreColor(score.score)
                                    : 'bg-muted',
                            )}
                            style={{
                                width: score?.valid
                                    ? `${score.score * 100}%`
                                    : '0%',
                            }}
                        />
                    </div>
                    {/* Only once there is something to say: no blank row. */}
                    {!invalid && message && (
                        <p className={cn('text-muted-foreground', 'text-xs')}>
                            {message}
                        </p>
                    )}
                </>
            )}
        </FormField>
    );
}
