import type React from 'react';
import type { UseFormReturn } from 'react-hook-form';

import { FormSection } from '@busypeople/app/pages/admin/storages/form';
import {
    LOCALE_DEFAULT,
    PLAN_NONE,
    STORAGE_NONE,
} from '@busypeople/app/pages/admin/workspaces/schema';
import type { WorkspaceFormValues } from '@busypeople/app/pages/admin/workspaces/schema';
import { FieldGroup } from '@busypeople/ui/components/field';
import {
    Form,
    FormField,
    FormInput,
    FormRootError,
    FormSelect,
    FormTextarea,
} from '@busypeople/ui/components/form';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@busypeople/ui/components/select';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

interface IWorkspaceFormProps {
    /** The storage section. */
    children: React.ReactNode;
    /** The submit button. */
    footer: React.ReactNode;
    form: UseFormReturn<WorkspaceFormValues>;
    /** A new workspace: its language can be left to the instance. */
    isNew: boolean;
    onSubmit: (values: WorkspaceFormValues) => Promise<void>;
    plans: { id: string; name: string }[];
    propertiesDescription: string;
    /** The slug field. */
    slug: React.ReactNode;
}

/**
 * The workspace properties and plan, in its panel. New and existing ones
 * give the slug field, the storage section and the submit button, which
 * differ.
 */
export function WorkspaceForm({
    children,
    footer,
    form,
    isNew,
    onSubmit,
    plans,
    propertiesDescription,
    slug,
}: IWorkspaceFormProps) {
    const { __, __p, locales } = useI18N();
    return (
        <Form
            className={cn('flex', 'flex-col', 'gap-6', 'w-full')}
            form={form}
            onSubmit={onSubmit}
        >
            <FormSection
                description={propertiesDescription}
                title={__('Properties')}
            >
                <FieldGroup>
                    <FormInput
                        control={form.control}
                        controlClassName={cn('max-w-sm')}
                        description={__('Display name of the workspace.')}
                        label={__('Name')}
                        name="name"
                        required
                    />
                    {slug}
                    <FormTextarea
                        control={form.control}
                        controlClassName={cn('max-w-sm')}
                        description={__(
                            'A short description of the workspace.',
                        )}
                        label={__('Description')}
                        name="description"
                        rows={3}
                    />
                    <FormSelect
                        control={form.control}
                        controlClassName={cn('w-64')}
                        description={__(
                            'The language of the accounts created when inviting people to this workspace. Existing accounts keep theirs.',
                        )}
                        label={__('Default language')}
                        name="locale"
                        options={[
                            ...(isNew
                                ? [
                                      {
                                          label: __p(
                                              'workspace-language',
                                              'Instance default',
                                          ),
                                          value: LOCALE_DEFAULT,
                                      },
                                  ]
                                : []),
                            ...locales.map((l) => ({
                                label: `${l.flag} ${l.localizedName}`,
                                value: l.code,
                            })),
                        ]}
                        placeholder={__('Select a language...')}
                    />
                </FieldGroup>
            </FormSection>

            <FormSection
                description={__(
                    'The offer this workspace is on, and its usage limits.',
                )}
                title={__('Plan')}
            >
                <FieldGroup>
                    <FormSelect
                        control={form.control}
                        controlClassName={cn('w-64')}
                        description={__(
                            'With no plan, the workspace has every feature and no limits.',
                        )}
                        label={__('Plan')}
                        name="plan"
                        options={[
                            { label: __('No plan'), value: PLAN_NONE },
                            ...plans.map((p) => ({
                                label: p.name,
                                value: p.id,
                            })),
                        ]}
                    />
                </FieldGroup>
            </FormSection>

            {children}

            <FormRootError />

            <div className={cn('flex', 'flex-wrap', 'gap-2')}>{footer}</div>
        </Form>
    );
}

interface IWorkspaceStorageSelectProps {
    /**
     * The storage used while none is picked: the instance default on
     * creation; none when not given.
     */
    defaultStorage?: string;
    description: string;
    form: UseFormReturn<WorkspaceFormValues>;
    storages: { id: string; is_default?: boolean; name: string }[];
}

/** The storage picker, with a "None" option. */
export function WorkspaceStorageSelect({
    defaultStorage,
    description,
    form,
    storages,
}: IWorkspaceStorageSelectProps) {
    const { __ } = useI18N();
    return (
        <FormField
            control={form.control}
            description={description}
            label={__('Storage backend')}
            name="storage"
        >
            {({ field, id, invalid }) => (
                <Select
                    name={field.name}
                    value={field.value ?? defaultStorage ?? STORAGE_NONE}
                    onValueChange={field.onChange}
                >
                    <SelectTrigger
                        aria-invalid={invalid}
                        className={cn('w-64')}
                        id={id}
                        onBlur={field.onBlur}
                    >
                        <SelectValue placeholder={__('Select a storage...')} />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value={STORAGE_NONE}>
                            {__('None')}
                        </SelectItem>
                        {storages.map((s) => (
                            <SelectItem key={s.id} value={s.id}>
                                {s.is_default
                                    ? // @gettext: %s is the storage name
                                      __('%s (default)', s.name)
                                    : s.name}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            )}
        </FormField>
    );
}
