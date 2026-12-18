import type { Control, FieldPath, FieldValues } from 'react-hook-form';

import { DatePicker } from '@busypeople/ui/components/date-picker';
import { FormField } from '@busypeople/ui/components/form';

import { DateTime } from 'luxon';

/** A form's day, kept as `yyyy-MM-dd`, picked from a calendar. */
export function FormDay<T extends FieldValues, N extends FieldPath<T>>({
    control,
    label,
    name,
    required,
}: {
    control: Control<T>;
    label: string;
    name: N;
    /** Must be picked: see {@link FormField}. */
    required?: boolean;
}) {
    return (
        <FormField
            control={control}
            label={label}
            name={name}
            required={required}
        >
            {({ field, id }) => {
                const day = DateTime.fromISO(String(field.value ?? ''));
                return (
                    <DatePicker
                        disabled={field.disabled}
                        id={id}
                        value={day.isValid ? day : undefined}
                        onChange={(d) => d && field.onChange(d.toISODate())}
                    />
                );
            }}
        </FormField>
    );
}
