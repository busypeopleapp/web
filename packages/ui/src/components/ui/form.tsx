import React from 'react';
import { Controller, FormProvider, useFormContext } from 'react-hook-form';
import type {
    Control,
    ControllerRenderProps,
    FieldPath,
    FieldValues,
    SubmitHandler,
    UseFormReturn,
} from 'react-hook-form';

import { Button } from '@busypeople/ui/components/button';
import type { IButtonProps } from '@busypeople/ui/components/button';
import { Checkbox } from '@busypeople/ui/components/checkbox';
import { ColorPicker } from '@busypeople/ui/components/color-picker';
import { DatePicker } from '@busypeople/ui/components/date-picker';
import { DateTimePicker } from '@busypeople/ui/components/date-time-picker';
import {
    Field,
    FieldContent,
    FieldDescription,
    FieldError,
    FieldLabel,
} from '@busypeople/ui/components/field';
import { Input } from '@busypeople/ui/components/input';
import { LabelNameInput } from '@busypeople/ui/components/label-name-input';
import { LucideIconPicker } from '@busypeople/ui/components/lucide-icon-picker';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@busypeople/ui/components/select';
import { Switch } from '@busypeople/ui/components/switch';
import { Textarea } from '@busypeople/ui/components/textarea';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { X } from 'lucide-react';
import type { DateTime } from 'luxon';

/**
 * A form wired to a react-hook-form instance: renders a `<form>` that
 * submits through `form.handleSubmit(onSubmit)`, and shares the instance
 * with {@link FormRootError} and {@link FormSubmit}. Browser validation is
 * off: the Zod schema validates.
 */
function Form<T extends FieldValues>({
    children,
    form,
    onSubmit,
    ...props
}: Omit<React.ComponentProps<'form'>, 'onSubmit'> & {
    form: UseFormReturn<T>;
    onSubmit: SubmitHandler<T>;
}) {
    return (
        <FormProvider {...form}>
            <form noValidate onSubmit={form.handleSubmit(onSubmit)} {...props}>
                {children}
            </form>
        </FormProvider>
    );
}

/** Props shared by every form field. */
interface IFormFieldProps<T extends FieldValues, N extends FieldPath<T>> {
    className?: string;
    control: Control<T>;
    /** Class names of the control itself (input, select trigger…). */
    controlClassName?: string;
    /**
     * Disables the control only. Unlike `disabled`, the value stays in the
     * submitted values: react-hook-form drops the values of disabled
     * fields.
     */
    controlDisabled?: boolean;
    description?: React.ReactNode;
    disabled?: boolean;
    label: React.ReactNode;
    labelClassName?: string;
    name: N;
    /**
     * Must be filled: a red asterisk after the label, and `aria-required`
     * on the control. The schema still validates.
     */
    required?: boolean;
}

/** What a {@link FormField} gives its control. */
interface IFormFieldControl<T extends FieldValues, N extends FieldPath<T>> {
    /** The ids of its description and its error, for `aria-describedby`. */
    describedBy?: string;
    field: ControllerRenderProps<T, N>;
    id: string;
    invalid: boolean;
    /**
     * The field must be filled: pass it on to the control as `required`
     * (every control here sets `aria-required` from it).
     */
    required?: boolean;
}

/**
 * A labelled field bound to a form value: label, control, description and
 * the field's validation error. Use it for controls without a dedicated
 * `Form*` component; `children` renders the control.
 */
function FormField<T extends FieldValues, N extends FieldPath<T>>({
    children,
    className,
    control,
    description,
    disabled,
    label,
    labelClassName,
    name,
    orientation = 'vertical',
    required,
}: Omit<IFormFieldProps<T, N>, 'controlClassName' | 'controlDisabled'> & {
    children: (props: IFormFieldControl<T, N>) => React.ReactNode;
    orientation?: 'horizontal' | 'vertical';
}) {
    const id = React.useId();
    return (
        <Controller
            control={control}
            disabled={disabled}
            name={name}
            render={({ field, fieldState }) => {
                const control = children({
                    describedBy:
                        [
                            description && `${id}-description`,
                            fieldState.invalid && `${id}-error`,
                        ]
                            .filter(Boolean)
                            .join(' ') || undefined,
                    field,
                    id,
                    invalid: fieldState.invalid,
                    required,
                });
                // Drawn by CSS: the label's text (its accessible name) stays
                // as given; `aria-required` says it.
                const labelClass = cn(
                    labelClassName,
                    required && [
                        "after:content-['*']",
                        'after:-ml-1',
                        'after:text-destructive',
                    ],
                );
                const error = fieldState.invalid && (
                    <FieldError
                        errors={[fieldState.error]}
                        id={`${id}-error`}
                    />
                );
                if (orientation === 'horizontal') {
                    return (
                        <Field
                            className={cn(className)}
                            data-invalid={fieldState.invalid}
                            orientation="horizontal"
                        >
                            {control}
                            <FieldContent>
                                <FieldLabel
                                    className={labelClass}
                                    data-required={required || undefined}
                                    htmlFor={id}
                                >
                                    {label}
                                </FieldLabel>
                                {description && (
                                    <FieldDescription id={`${id}-description`}>
                                        {description}
                                    </FieldDescription>
                                )}
                                {error}
                            </FieldContent>
                        </Field>
                    );
                }
                return (
                    <Field
                        className={cn(className)}
                        data-invalid={fieldState.invalid}
                    >
                        <FieldLabel
                            className={labelClass}
                            data-required={required || undefined}
                            htmlFor={id}
                        >
                            {label}
                        </FieldLabel>
                        {description && (
                            <FieldDescription id={`${id}-description`}>
                                {description}
                            </FieldDescription>
                        )}
                        {control}
                        {error}
                    </Field>
                );
            }}
        />
    );
}

/** "12 / 140 characters", in red past the limit. An emoji counts as one. */
function CharacterCount({
    id,
    max,
    value,
}: {
    id: string;
    max: number;
    value: string;
}) {
    const { __ } = useI18N();
    const count = Array.from(value).length;
    return (
        <p
            className={cn(
                'tabular-nums',
                'text-right',
                'text-xs',

                count > max ? 'text-destructive' : 'text-muted-foreground',
            )}
            data-slot="form-character-count"
            id={id}
        >
            {__('%1$d / %2$d characters', count, max)}
        </p>
    );
}

/**
 * A text input. With `type="number"`, an empty input is `null` and any
 * other value a number. With `countTo`, it says how many characters are
 * typed out of this limit; the schema still validates.
 */
function FormInput<T extends FieldValues, N extends FieldPath<T>>({
    autoComplete,
    controlClassName,
    controlDisabled,
    countTo,
    describedBy,
    ignorePasswordManagers,
    placeholder,
    revealable,
    type = 'text',
    ...props
}: IFormFieldProps<T, N> & {
    autoComplete?: string;
    /** The most characters it takes, counted under it. */
    countTo?: number;
    /** The id of a text that describes it, shown elsewhere in the form. */
    describedBy?: string;
    /** Keeps password managers away (see `Input`). */
    ignorePasswordManagers?: boolean;
    placeholder?: string;
    /** For a password, shows the button that reveals it (see `Input`). */
    revealable?: boolean;
    type?: React.HTMLInputTypeAttribute;
}) {
    return (
        <FormField {...props}>
            {({ field, id, invalid, required }) => (
                <>
                    <Input
                        {...field}
                        aria-describedby={
                            cn(describedBy, countTo && `${id}-count`) ||
                            undefined
                        }
                        aria-invalid={invalid}
                        autoComplete={autoComplete}
                        className={cn(controlClassName)}
                        disabled={field.disabled || controlDisabled}
                        id={id}
                        ignorePasswordManagers={ignorePasswordManagers}
                        placeholder={placeholder}
                        required={required}
                        revealable={revealable}
                        type={type}
                        value={field.value ?? ''}
                        onChange={(event) =>
                            field.onChange(
                                type === 'number'
                                    ? event.target.value === ''
                                        ? null
                                        : event.target.valueAsNumber
                                    : event.target.value,
                            )
                        }
                    />
                    {!!countTo && (
                        <CharacterCount
                            id={`${id}-count`}
                            max={countTo}
                            value={String(field.value ?? '')}
                        />
                    )}
                </>
            )}
        </FormField>
    );
}

/** A multi-line text input. */
function FormTextarea<T extends FieldValues, N extends FieldPath<T>>({
    controlClassName,
    controlDisabled,
    placeholder,
    rows,
    ...props
}: IFormFieldProps<T, N> & { placeholder?: string; rows?: number }) {
    return (
        <FormField {...props}>
            {({ field, id, invalid, required }) => (
                <Textarea
                    {...field}
                    aria-invalid={invalid}
                    className={cn(controlClassName)}
                    disabled={field.disabled || controlDisabled}
                    id={id}
                    placeholder={placeholder}
                    required={required}
                    rows={rows}
                    value={field.value ?? ''}
                />
            )}
        </FormField>
    );
}

/** An on/off switch, label on its right. */
function FormSwitch<T extends FieldValues, N extends FieldPath<T>>({
    controlClassName,
    controlDisabled,
    ...props
}: IFormFieldProps<T, N>) {
    return (
        <FormField {...props} orientation="horizontal">
            {({ field, id, invalid, required }) => (
                <Switch
                    aria-invalid={invalid}
                    checked={Boolean(field.value)}
                    className={cn(controlClassName)}
                    disabled={field.disabled || controlDisabled}
                    id={id}
                    name={field.name}
                    required={required}
                    onBlur={field.onBlur}
                    onCheckedChange={field.onChange}
                />
            )}
        </FormField>
    );
}

/** A checkbox, label on its right. */
function FormCheckbox<T extends FieldValues, N extends FieldPath<T>>({
    controlClassName,
    controlDisabled,
    ...props
}: IFormFieldProps<T, N>) {
    return (
        <FormField {...props} orientation="horizontal">
            {({ field, id, invalid, required }) => (
                <Checkbox
                    aria-invalid={invalid}
                    checked={Boolean(field.value)}
                    className={cn(controlClassName)}
                    disabled={field.disabled || controlDisabled}
                    id={id}
                    name={field.name}
                    required={required}
                    onBlur={field.onBlur}
                    onCheckedChange={(checked) =>
                        field.onChange(checked === true)
                    }
                />
            )}
        </FormField>
    );
}

/** An option of a {@link FormSelect}. */
interface IFormSelectOption {
    label: React.ReactNode;
    value: string;
}

/** A drop-down list of options; the value is the option's `value`. */
function FormSelect<T extends FieldValues, N extends FieldPath<T>>({
    controlClassName,
    controlDisabled,
    options,
    placeholder,
    ...props
}: IFormFieldProps<T, N> & {
    options: IFormSelectOption[];
    placeholder?: string;
}) {
    return (
        <FormField {...props}>
            {({ field, id, invalid, required }) => (
                <Select
                    disabled={field.disabled || controlDisabled}
                    name={field.name}
                    required={required}
                    value={field.value ?? ''}
                    onValueChange={field.onChange}
                >
                    <SelectTrigger
                        aria-invalid={invalid}
                        className={cn(controlClassName)}
                        id={id}
                        onBlur={field.onBlur}
                    >
                        <SelectValue placeholder={placeholder} />
                    </SelectTrigger>
                    <SelectContent>
                        {options.map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                                {option.label}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            )}
        </FormField>
    );
}

/**
 * A date picker; the value is a Luxon `DateTime`, or null for no date
 * (undefined would make react-hook-form fall back to the default value).
 * With `clearLabel`, a button next to a picked date clears it to null; the
 * label is its accessible name.
 */
function FormDatePicker<T extends FieldValues, N extends FieldPath<T>>({
    clearLabel,
    controlClassName,
    controlDisabled,
    disabledDays,
    placeholder,
    ...props
}: IFormFieldProps<T, N> & {
    clearLabel?: string;
    disabledDays?: React.ComponentProps<typeof DatePicker>['disabledDays'];
    placeholder?: string;
}) {
    return (
        <FormField {...props}>
            {({ field, id, required }) => {
                const disabled = field.disabled || controlDisabled;
                const picker = (
                    <DatePicker
                        className={cn(!clearLabel && controlClassName)}
                        disabled={disabled}
                        disabledDays={disabledDays}
                        id={id}
                        placeholder={placeholder}
                        required={required}
                        value={(field.value as DateTime | null) ?? undefined}
                        onChange={(date) => field.onChange(date ?? null)}
                    />
                );
                if (!clearLabel) {
                    return picker;
                }
                return (
                    // The control class goes on the picker and its clear
                    // button together, so the button stays inside the width.
                    <div
                        className={cn(
                            'flex',
                            'gap-2',
                            'items-center',
                            controlClassName,
                        )}
                    >
                        {picker}
                        {field.value && (
                            <Button
                                aria-label={clearLabel}
                                disabled={disabled}
                                size="icon"
                                type="button"
                                variant="ghost"
                                onClick={() => field.onChange(null)}
                            >
                                <X className={cn('size-4')} />
                            </Button>
                        )}
                    </div>
                );
            }}
        </FormField>
    );
}

/**
 * A date and a time; the value is a Luxon `DateTime`, or `null` when none
 * is picked.
 */
function FormDateTimePicker<T extends FieldValues, N extends FieldPath<T>>({
    controlClassName,
    controlDisabled,
    disabledDays,
    placeholder,
    ...props
}: IFormFieldProps<T, N> & {
    disabledDays?: React.ComponentProps<typeof DateTimePicker>['disabledDays'];
    placeholder?: string;
}) {
    return (
        <FormField {...props}>
            {({ field, id, required }) => (
                <DateTimePicker
                    className={cn(controlClassName)}
                    disabled={field.disabled || controlDisabled}
                    disabledDays={disabledDays}
                    id={id}
                    placeholder={placeholder}
                    required={required}
                    value={(field.value as DateTime | null) ?? undefined}
                    onChange={(value) => field.onChange(value ?? null)}
                />
            )}
        </FormField>
    );
}

/**
 * A color picker; the value is the color string.
 *
 * @public Part of the `Form*` set; no form uses it yet.
 */
export function FormColorPicker<T extends FieldValues, N extends FieldPath<T>>({
    controlClassName,
    controlDisabled,
    placeholder,
    ...props
}: IFormFieldProps<T, N> & { placeholder?: string }) {
    return (
        <FormField {...props}>
            {({ field, required }) => (
                <ColorPicker
                    className={cn(controlClassName)}
                    disabled={field.disabled || controlDisabled}
                    placeholder={placeholder}
                    required={required}
                    value={field.value ?? ''}
                    onValueChange={field.onChange}
                />
            )}
        </FormField>
    );
}

/**
 * A label category's or value's name (or short name, with `short`),
 * checked as it's typed: see {@link LabelNameInput}.
 */
function FormLabelName<T extends FieldValues, N extends FieldPath<T>>({
    controlClassName,
    controlDisabled,
    short,
    taken,
    ...props
}: IFormFieldProps<T, N> & { short?: boolean; taken?: string[] }) {
    return (
        <FormField {...props}>
            {({ field, id, invalid, required }) => (
                <LabelNameInput
                    className={cn(controlClassName)}
                    disabled={field.disabled || controlDisabled}
                    formError={invalid}
                    id={id}
                    name={field.name}
                    ref={field.ref}
                    required={required}
                    short={short}
                    taken={taken}
                    value={field.value ?? ''}
                    onBlur={field.onBlur}
                    onValueChange={field.onChange}
                />
            )}
        </FormField>
    );
}

/** A Lucide icon picker; the value is the icon name, or undefined. */
function FormIconPicker<T extends FieldValues, N extends FieldPath<T>>({
    controlClassName,
    controlDisabled,
    placeholder,
    ...props
}: IFormFieldProps<T, N> & { placeholder?: string }) {
    return (
        <FormField {...props}>
            {({ field, required }) => (
                <LucideIconPicker
                    className={cn(controlClassName)}
                    disabled={field.disabled || controlDisabled}
                    placeholder={placeholder}
                    required={required}
                    value={field.value ?? undefined}
                    onValueChange={field.onChange}
                />
            )}
        </FormField>
    );
}

/**
 * The form-level error: `errors.root`, set by `setServiceErrors` when the
 * server rejects the request. Renders nothing without one.
 */
function FormRootError({ className }: { className?: string }) {
    const { formState } = useFormContext();
    if (!formState.errors.root) {
        return null;
    }
    return (
        <FieldError
            className={cn(className)}
            errors={[formState.errors.root]}
        />
    );
}

/** The submit button, disabled while the form is submitting. */
function FormSubmit({ disabled, ...props }: Omit<IButtonProps, 'type'>) {
    const { formState } = useFormContext();
    return (
        <Button
            disabled={disabled || formState.isSubmitting}
            type="submit"
            {...props}
        />
    );
}

export {
    Form,
    FormCheckbox,
    FormDatePicker,
    FormDateTimePicker,
    FormField,
    FormIconPicker,
    FormInput,
    FormLabelName,
    FormRootError,
    FormSelect,
    FormSubmit,
    FormSwitch,
    FormTextarea,
    type IFormFieldControl,
    type IFormSelectOption,
};
