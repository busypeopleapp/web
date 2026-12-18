import type { FieldValues, Path, UseFormReturn } from 'react-hook-form';

import {
    getServiceError,
    isConflictError,
    isServiceError,
} from '@busypeople/lib/error/service.error';

/** Options of {@link setServiceErrors}. */
export interface ISetServiceErrorsOptions<T extends FieldValues> {
    /**
     * Where a conflict (409, for example a name already taken) goes: on this
     * field with this message, instead of the form-level error.
     */
    conflict?: { field: Path<T>; message: string };
    /**
     * Form paths of the API fields named differently in the form, by API
     * field name (for example `{ due_date: 'dueDate' }`). Other fields keep
     * their API name.
     */
    fields?: Partial<Record<string, Path<T>>>;
}

/**
 * Sets a root error and per-field errors on a react-hook-form instance
 * from a service error.
 *
 * The root error is built from `serviceError.message`, with
 * `serviceError.details` appended when present. Per-field errors from
 * `serviceError.fields` are forwarded to `form.setError`, under the form
 * path `options.fields` gives for them, or else their API name.
 *
 * A conflict goes on `options.conflict.field` instead, when given.
 *
 * @param form    - The react-hook-form instance.
 * @param error   - The caught error value.
 * @param options - Where to put a conflict, and the renamed fields.
 * @returns `true` when the error was a service error.
 */
export function setServiceErrors<T extends FieldValues>(
    form: UseFormReturn<T>,
    error: unknown,
    options: ISetServiceErrorsOptions<T> = {},
): boolean {
    if (!isServiceError(error)) {
        return false;
    }

    if (options.conflict && isConflictError(error)) {
        form.setError(options.conflict.field, {
            message: options.conflict.message,
        });
        return true;
    }

    const serviceError = getServiceError(error)!;

    const parts = [serviceError.message];
    if (serviceError.details?.length) {
        parts.push(...serviceError.details);
    }
    form.setError('root', { message: parts.join('\n') });

    const fields = serviceError.fields ?? {};
    for (const [key, messages] of Object.entries(fields)) {
        form.setError(options.fields?.[key] ?? (key as Path<T>), {
            message: messages.join(', '),
        });
    }

    return true;
}
