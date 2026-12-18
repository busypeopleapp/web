import React from 'react';
import { Controller, useWatch } from 'react-hook-form';
import type { UseFormReturn } from 'react-hook-form';

import type {
    LimitField,
    PlanFormValues,
} from '@busypeople/app/pages/admin/plans/schema';
import { Checkbox } from '@busypeople/ui/components/checkbox';
import { FieldGroup } from '@busypeople/ui/components/field';
import {
    Form,
    FormField,
    FormInput,
    FormRootError,
    FormSubmit,
    FormTextarea,
} from '@busypeople/ui/components/form';
import { Input } from '@busypeople/ui/components/input';
import { Label } from '@busypeople/ui/components/label';
import { Switch } from '@busypeople/ui/components/switch';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Save } from 'lucide-react';

/** A feature or a setting limit a plan can have, as the server lists it. */
export interface IPlanEntry {
    description?: string;
    key: string;
    title: string;
}

interface IPlanFormProps {
    /** Buttons after the submit one (cancel, delete…). */
    actions?: React.ReactNode;
    /** The features a plan can include (server's list). */
    features: IPlanEntry[];
    form: UseFormReturn<PlanFormValues>;
    /** The workspace settings a plan can cap (server's list). */
    limits: IPlanEntry[];
    onSubmit: (values: PlanFormValues) => Promise<void>;
    /** Shown, not changed: every control disabled, no submit nor actions. */
    readOnly?: boolean;
    submitLabel: string;
    submittingLabel: string;
}

/**
 * A plan, in its panel: its name and description, its usage limits, the
 * features it includes and its caps on workspace settings (both listed by
 * the server).
 */
export function PlanForm({
    actions,
    features,
    form,
    limits,
    onSubmit,
    readOnly = false,
    submitLabel,
    submittingLabel,
}: IPlanFormProps) {
    const { __ } = useI18N();
    const unlimited = useWatch({ control: form.control, name: 'unlimited' });

    const limitFields: {
        description: string;
        field: LimitField;
        label: string;
        suffix?: string;
    }[] = [
        {
            description: __('Maximum number of users allowed.'),
            field: 'users',
            label: __('Users'),
        },
        {
            description: __('Maximum storage allowed.'),
            field: 'storage',
            label: __('Storage'),
            suffix: __('GB'),
        },
        {
            description: __('Maximum number of messages allowed.'),
            field: 'messages',
            label: __('Messages'),
        },
        {
            description: __('Maximum number of projects allowed.'),
            field: 'projects',
            label: __('Projects'),
        },
        {
            description: __('Maximum number of documents allowed.'),
            field: 'documents',
            label: __('Documents'),
        },
        {
            description: __(
                'Most people in one call, at least 2. The workspace setting may lower it.',
            ),
            field: 'call_participants',
            label: __('Max people in a call'),
        },
        {
            description: __(
                'Hours of calls per calendar month (UTC), whatever the number of people in them. When used up, calls end and none can start until the next month.',
            ),
            field: 'call_hours',
            label: __('Call hours per month'),
        },
    ];

    return (
        <Form
            className={cn('flex', 'flex-col', 'gap-6', 'w-full')}
            form={form}
            onSubmit={onSubmit}
        >
            {/* Read-only: a disabled fieldset disables every control in it,
                switches and checkboxes included. */}
            <fieldset
                className={cn('contents')}
                data-slot="plan-fields"
                disabled={readOnly}
            >
                <FormInput
                    control={form.control}
                    description={__('Display name of the plan.')}
                    label={__('Name')}
                    name="name"
                    required
                />
                <FormTextarea
                    control={form.control}
                    description={__(
                        'What the plan is for, for instance admins.',
                    )}
                    label={__('Description')}
                    name="description"
                    rows={3}
                />

                <section className={cn('flex', 'flex-col', 'gap-4')}>
                    <header>
                        <h3 className={cn('font-semibold', 'text-sm')}>
                            {__('Limits')}
                        </h3>
                        <p className={cn('text-muted-foreground', 'text-sm')}>
                            {__(
                                'Set resource limits for this plan. Toggle unlimited to remove a limit.',
                            )}
                        </p>
                    </header>
                    <FieldGroup>
                        {limitFields.map(
                            ({ description, field, label, suffix }) => (
                                <FormField
                                    control={form.control}
                                    description={description}
                                    key={field}
                                    label={label}
                                    name={field}
                                    required={!unlimited[field]}
                                >
                                    {({
                                        field: input,
                                        id,
                                        invalid,
                                        required,
                                    }) => (
                                        <div
                                            className={cn(
                                                'flex',
                                                'gap-4',
                                                'items-center',
                                            )}
                                        >
                                            <div
                                                className={cn(
                                                    'flex',
                                                    'gap-2',
                                                    'items-center',
                                                )}
                                            >
                                                <Input
                                                    {...input}
                                                    aria-invalid={invalid}
                                                    className={cn('max-w-48')}
                                                    disabled={unlimited[field]}
                                                    id={id}
                                                    min={0}
                                                    placeholder="0"
                                                    required={required}
                                                    step={
                                                        field === 'storage'
                                                            ? '1'
                                                            : undefined
                                                    }
                                                    type="number"
                                                    value={input.value ?? ''}
                                                    onChange={(e) =>
                                                        input.onChange(
                                                            e.target.value ===
                                                                ''
                                                                ? null
                                                                : e.target
                                                                      .valueAsNumber,
                                                        )
                                                    }
                                                />
                                                {suffix && (
                                                    <span
                                                        className={cn(
                                                            'text-muted-foreground',
                                                            'text-sm',
                                                        )}
                                                    >
                                                        {suffix}
                                                    </span>
                                                )}
                                            </div>
                                            <UnlimitedSwitch
                                                field={field}
                                                form={form}
                                                label={__('Unlimited')}
                                            />
                                        </div>
                                    )}
                                </FormField>
                            ),
                        )}
                    </FieldGroup>
                </section>

                <section className={cn('flex', 'flex-col', 'gap-4')}>
                    <header>
                        <h3 className={cn('font-semibold', 'text-sm')}>
                            {__('Features')}
                        </h3>
                        <p className={cn('text-muted-foreground', 'text-sm')}>
                            {__(
                                'What workspaces on this plan can turn on. Left out, the feature reads as off for them.',
                            )}
                        </p>
                    </header>
                    <FormField
                        control={form.control}
                        label={__('Included features')}
                        labelClassName={cn('sr-only')}
                        name="features"
                    >
                        {({ field }) => (
                            <div className={cn('flex', 'flex-col', 'gap-3')}>
                                {features.map((feature) => (
                                    <Label
                                        className={cn(
                                            'cursor-pointer',
                                            'font-normal',
                                            'items-start',
                                        )}
                                        key={feature.key}
                                    >
                                        <Checkbox
                                            checked={field.value.includes(
                                                feature.key,
                                            )}
                                            className={cn('mt-0.5')}
                                            onCheckedChange={(checked) =>
                                                field.onChange(
                                                    checked === true
                                                        ? [
                                                              ...field.value,
                                                              feature.key,
                                                          ]
                                                        : field.value.filter(
                                                              (k) =>
                                                                  k !==
                                                                  feature.key,
                                                          ),
                                                )
                                            }
                                        />
                                        <span
                                            className={cn('flex', 'flex-col')}
                                        >
                                            <span className={cn('font-medium')}>
                                                {feature.title}
                                            </span>
                                            {feature.description && (
                                                <span
                                                    className={cn(
                                                        'text-muted-foreground',
                                                        'text-xs',
                                                    )}
                                                >
                                                    {feature.description}
                                                </span>
                                            )}
                                        </span>
                                    </Label>
                                ))}
                            </div>
                        )}
                    </FormField>
                </section>

                {limits.length > 0 && (
                    <section className={cn('flex', 'flex-col', 'gap-4')}>
                        <header>
                            <h3 className={cn('font-semibold', 'text-sm')}>
                                {__('Setting limits')}
                            </h3>
                            <p
                                className={cn(
                                    'text-muted-foreground',
                                    'text-sm',
                                )}
                            >
                                {__(
                                    'Highest values workspace admins can set. Empty: the instance’s own limit.',
                                )}
                            </p>
                        </header>
                        <FieldGroup>
                            {limits.map((entry) => (
                                <FormField
                                    control={form.control}
                                    description={entry.description}
                                    key={entry.key}
                                    label={entry.title}
                                    name={`setting_limits.${entry.key}`}
                                >
                                    {({ field: input, id, invalid }) => (
                                        <Input
                                            aria-invalid={invalid}
                                            className={cn('max-w-48')}
                                            id={id}
                                            min={0}
                                            name={input.name}
                                            placeholder={__('Instance limit')}
                                            ref={input.ref}
                                            step="1"
                                            type="number"
                                            value={input.value ?? ''}
                                            onBlur={input.onBlur}
                                            onChange={(e) =>
                                                input.onChange(
                                                    e.target.value === ''
                                                        ? null
                                                        : e.target
                                                              .valueAsNumber,
                                                )
                                            }
                                        />
                                    )}
                                </FormField>
                            ))}
                        </FieldGroup>
                    </section>
                )}
            </fieldset>

            <FormRootError />

            {!readOnly && (
                <div className={cn('flex', 'flex-wrap', 'gap-2')}>
                    <FormSubmit disabled={!form.formState.isDirty}>
                        <Save className={cn('size-4')} />
                        {form.formState.isSubmitting
                            ? submittingLabel
                            : submitLabel}
                    </FormSubmit>
                    {actions}
                </div>
            )}
        </Form>
    );
}

/**
 * The "unlimited" switch of a limit: on clears the value, off starts it
 * at 0.
 */
function UnlimitedSwitch({
    field,
    form,
    label,
}: {
    field: LimitField;
    form: UseFormReturn<PlanFormValues>;
    label: string;
}) {
    const id = React.useId();
    return (
        <Controller
            control={form.control}
            name={`unlimited.${field}`}
            render={({ field: unlimited }) => (
                <div className={cn('flex', 'gap-2', 'items-center')}>
                    <Switch
                        checked={unlimited.value}
                        id={id}
                        onCheckedChange={(checked) => {
                            unlimited.onChange(checked);
                            form.setValue(field, checked ? null : 0);
                            form.clearErrors(field);
                        }}
                    />
                    <label
                        className={cn('text-muted-foreground', 'text-sm')}
                        htmlFor={id}
                    >
                        {label}
                    </label>
                </div>
            )}
        />
    );
}
