import { type ReactNode, useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Link } from 'react-router';

import type { ILabelsAdmin } from '@busypeople/app/pages/workspace/labels/admin';
import {
    categoryFormValues,
    categorySchema,
    type CategoryFormInput,
    type CategoryFormValues,
    type ILabelFormMessages,
    takenNames,
    toCategoryPatchInput,
    toCategoryPostInput,
    toValuePatchInput,
    toValuePostInput,
    valueFormValues,
    valueSchema,
    type ValueFormInput,
    type ValueFormValues,
} from '@busypeople/app/pages/workspace/labels/schema';
import { ValueList } from '@busypeople/app/pages/workspace/labels/value-list';
import { describeError } from '@busypeople/lib/error/describe';
import { isConflictError } from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import type {
    ILabelCategoryValues,
    ILabelValue,
} from '@busypeople/lib/labels/types';
import { labelManagedByGroup } from '@busypeople/lib/projects/groups';
import { Badge } from '@busypeople/ui/components/badge';
import { Button } from '@busypeople/ui/components/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from '@busypeople/ui/components/collapsible';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import {
    Form,
    FormColorPicker,
    FormField,
    FormLabelName,
    FormRootError,
    FormSubmit,
    FormSwitch,
    FormTextarea,
} from '@busypeople/ui/components/form';
import { LabelChipPreview } from '@busypeople/ui/components/label-chip';
import {
    type LabelDeletion,
    LabelDeleteDialog,
} from '@busypeople/ui/components/label-delete-dialog';
import { LabelPrioritySelect } from '@busypeople/ui/components/label-priority-select';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react';

const GREY = '#6b7280';

/**
 * A save refused because the category belongs to the project's group (a
 * stale view): what to say, or null for another error.
 */
function useManagedByGroupMessage(): (err: unknown) => null | string {
    const { __ } = useI18N();
    return (err) => {
        const refusal = labelManagedByGroup(err);
        if (!refusal) return null;
        return refusal.group
            ? __(
                  'This category is managed by the group %s: change it in the group’s labels.',
                  refusal.group.name,
              )
            : __(
                  'This category is managed by the project’s group: change it in the group’s labels.',
              );
    };
}

/** The label forms' own messages, translated. */
function useFormMessages(): ILabelFormMessages {
    const { __ } = useI18N();
    return useMemo(
        () => ({
            name: __(
                'A name is 1 to 16 letters, digits, - _ or ., starting with a letter or digit.',
            ),
            short: __(
                'A short name is 1 to 5 letters, digits, - _ or ., starting with a letter or digit.',
            ),
            takenName: __('This name is already used.'),
            takenShort: __('This short name is already used.'),
        }),
        [__],
    );
}

/** What a dialog edits: a new or existing category, or a value. */
type Editing =
    | { category?: ILabelCategoryValues; kind: 'category' }
    | {
          category: ILabelCategoryValues;
          kind: 'value';
          value?: ILabelCategoryValues['values'][number];
      };

/** Where label settings are: what they label, and how they save. */
interface ILabelsScope {
    /** Saves changes. */
    admin: ILabelsAdmin;
    /** The categories with their values, by priority. */
    categories: ILabelCategoryValues[];
    /**
     * The list of the labelled items filtered on an expression; none where
     * there is no such list (a project group's labels).
     */
    itemsPath?: (expression: string) => string;
    /**
     * Why a category can't be changed here (one a project's group manages),
     * said by it; null for those that can.
     */
    readOnlyNote?: (category: ILabelCategoryValues) => ReactNode;
    /** Reads the categories again, once something changed. */
    reload: () => void;
    /** A project's task labels, or the workspace's page labels. */
    scope: 'pages' | 'tasks';
}

/**
 * Label categories and their values, for their admins: each category with
 * its priority (changed at once), "several values", and its values in
 * their order (dragged); created, edited and deleted in dialogs. Changes
 * reach everyone through `labels.changed`.
 */
export function LabelsCard({
    admin,
    canManage: canManageScope,
    categories,
    itemsPath,
    readOnlyNote,
    reload,
    scope,
}: ILabelsScope & { canManage: boolean }) {
    const { __, __n, __p } = useI18N();
    // Shown only in a read-only workspace, whatever the scope.
    const { readOnly } = useWorkspaceState();
    const canManage = canManageScope && !readOnly;
    const { getLogger } = useLogger();
    const [editing, setEditing] = useState<Editing | null>(null);
    const [deleting, setDeleting] = useState<null | {
        category: ILabelCategoryValues;
        value?: ILabelValue;
    }>(null);

    const logger = getLogger('@busypeople/app/pages/workspace/labels/settings');

    const setPriority = async (
        category: ILabelCategoryValues,
        priority: number,
    ) => {
        try {
            await admin.updateCategory(category.id, { priority });
        } catch (err) {
            logger.debug('failed to set a priority', describeError(err));
        }
        reload();
    };

    const move = async (
        category: ILabelCategoryValues,
        value: ILabelValue,
        position: number,
    ) => {
        try {
            await admin.updateValue(category.id, value.id, { position });
        } finally {
            reload();
        }
    };

    const remove = async () => {
        if (!deleting) return;
        const { category, value } = deleting;
        try {
            if (value) {
                await admin.deleteValue(category.id, value.id);
            } else {
                await admin.deleteCategory(category.id);
            }
        } catch (err) {
            // The group's: shown read-only once read again.
            if (labelManagedByGroup(err)) reload();
            throw err;
        }
        reload();
    };

    const deletion: LabelDeletion | null = deleting
        ? deleting.value
            ? {
                  items:
                      (deleting.value as ILabelCategoryValues['values'][number])
                          .count ?? undefined,
                  kind: 'value',
                  label: { category: deleting.category, value: deleting.value },
              }
            : {
                  kind: 'category',
                  name: deleting.category.name,
                  values: deleting.category.values.length,
              }
        : null;

    return (
        <Card data-slot="labels-settings">
            <CardHeader>
                <CardTitle>{__p('labels', 'Labels')}</CardTitle>
                <CardDescription>
                    {scope === 'tasks'
                        ? __(
                              'Labels are written category::value. A category takes one value per task, or several; its priority orders it everywhere.',
                          )
                        : __(
                              'Labels are written category::value. A category takes one value per page, or several; its priority orders it everywhere.',
                          )}
                </CardDescription>
            </CardHeader>
            <CardContent className={cn('flex', 'flex-col', 'gap-3')}>
                {categories.length === 0 && (
                    <p className={cn('text-muted-foreground', 'text-sm')}>
                        {__('No labels yet.')}
                    </p>
                )}
                {categories.map((category) => {
                    const note = readOnlyNote?.(category) ?? null;
                    // Its own admins only: not one the project's group manages.
                    const canEdit = canManage && note === null;
                    return (
                        <Collapsible
                            className={cn('border', 'rounded-md')}
                            data-slot="label-category"
                            key={category.id}
                        >
                            <div
                                className={cn(
                                    'flex',
                                    'flex-wrap',
                                    'gap-2',
                                    'items-center',
                                    'p-2',
                                )}
                            >
                                <CollapsibleTrigger
                                    className={cn(
                                        'cursor-pointer',
                                        'flex',
                                        'gap-2',
                                        'group',
                                        'items-center',
                                        'min-w-0',
                                    )}
                                >
                                    <ChevronRight
                                        aria-hidden
                                        className={cn(
                                            'group-data-[state=open]:rotate-90',
                                            'shrink-0',
                                            'size-4',
                                            'transition-transform',
                                        )}
                                    />
                                    <span
                                        aria-hidden
                                        className={cn(
                                            'rounded-full',
                                            'shrink-0',
                                            'size-3',
                                        )}
                                        style={{
                                            backgroundColor: category.color,
                                        }}
                                    />
                                    <span
                                        className={cn(
                                            'font-medium',
                                            'font-mono',
                                            'truncate',
                                        )}
                                    >
                                        {category.name}
                                    </span>
                                    {category.short && (
                                        <span
                                            className={cn(
                                                'font-mono',
                                                'text-muted-foreground',
                                                'text-xs',
                                            )}
                                        >
                                            {category.short}
                                        </span>
                                    )}
                                    <span
                                        className={cn(
                                            'text-muted-foreground',
                                            'text-xs',
                                        )}
                                    >
                                        {__n(
                                            '%d value',
                                            '%d values',
                                            category.values.length,
                                            category.values.length,
                                        )}
                                    </span>
                                </CollapsibleTrigger>
                                {category.multiple && (
                                    <Badge variant="secondary">
                                        {__('Several values')}
                                    </Badge>
                                )}
                                {note}
                                <div
                                    className={cn(
                                        'flex',
                                        'gap-1',
                                        'items-center',
                                        'ml-auto',
                                    )}
                                >
                                    <LabelPrioritySelect
                                        aria-label={__(
                                            'Priority of %s',
                                            category.name,
                                        )}
                                        disabled={!canEdit}
                                        value={category.priority}
                                        onValueChange={(p) =>
                                            void setPriority(category, p)
                                        }
                                    />
                                    {canEdit && (
                                        <>
                                            <Button
                                                aria-label={__(
                                                    'Edit %s',
                                                    category.name,
                                                )}
                                                size="icon"
                                                title={__('Edit')}
                                                type="button"
                                                variant="ghost"
                                                onClick={() =>
                                                    setEditing({
                                                        category,
                                                        kind: 'category',
                                                    })
                                                }
                                            >
                                                <Pencil aria-hidden />
                                            </Button>
                                            <Button
                                                aria-label={__(
                                                    'Delete %s',
                                                    category.name,
                                                )}
                                                size="icon"
                                                title={__('Delete')}
                                                type="button"
                                                variant="ghost"
                                                onClick={() =>
                                                    setDeleting({ category })
                                                }
                                            >
                                                <Trash2 aria-hidden />
                                            </Button>
                                        </>
                                    )}
                                </div>
                            </div>
                            <CollapsibleContent
                                className={cn(
                                    'border-t',
                                    'flex',
                                    'flex-col',
                                    'gap-2',
                                    'p-2',
                                )}
                            >
                                <ValueList
                                    actions={(value) =>
                                        canEdit && (
                                            <>
                                                <Button
                                                    aria-label={__(
                                                        'Edit %s',
                                                        value.name,
                                                    )}
                                                    className={cn('size-7')}
                                                    size="icon"
                                                    type="button"
                                                    variant="ghost"
                                                    onClick={() =>
                                                        setEditing({
                                                            category,
                                                            kind: 'value',
                                                            value,
                                                        })
                                                    }
                                                >
                                                    <Pencil aria-hidden />
                                                </Button>
                                                <Button
                                                    aria-label={__(
                                                        'Delete %s',
                                                        value.name,
                                                    )}
                                                    className={cn('size-7')}
                                                    size="icon"
                                                    type="button"
                                                    variant="ghost"
                                                    onClick={() =>
                                                        setDeleting({
                                                            category,
                                                            value,
                                                        })
                                                    }
                                                >
                                                    <Trash2 aria-hidden />
                                                </Button>
                                            </>
                                        )
                                    }
                                    canManage={canEdit}
                                    category={category}
                                    onMove={(value, position) =>
                                        move(category, value, position)
                                    }
                                />
                                {canEdit && (
                                    <Button
                                        className={cn('self-start')}
                                        size="sm"
                                        type="button"
                                        variant="ghost"
                                        onClick={() =>
                                            setEditing({
                                                category,
                                                kind: 'value',
                                            })
                                        }
                                    >
                                        <Plus aria-hidden />
                                        {__('Add a value')}
                                    </Button>
                                )}
                            </CollapsibleContent>
                        </Collapsible>
                    );
                })}
                {canManage && (
                    <Button
                        className={cn('self-start')}
                        size="sm"
                        type="button"
                        variant="outline"
                        onClick={() => setEditing({ kind: 'category' })}
                    >
                        <Plus aria-hidden />
                        {__('New category')}
                    </Button>
                )}
            </CardContent>
            {editing?.kind === 'category' && (
                <CategoryDialog
                    admin={admin}
                    category={editing.category}
                    itemsPath={itemsPath}
                    others={categories}
                    scope={scope}
                    onClose={() => setEditing(null)}
                    onSaved={reload}
                />
            )}
            {editing?.kind === 'value' && (
                <ValueDialog
                    admin={admin}
                    category={editing.category}
                    value={editing.value}
                    onClose={() => setEditing(null)}
                    onSaved={reload}
                />
            )}
            <LabelDeleteDialog
                deletion={deletion}
                scope={scope}
                onConfirm={remove}
                onOpenChange={(open) => !open && setDeleting(null)}
            />
        </Card>
    );
}

/** A new or existing category, in a dialog. */
function CategoryDialog({
    admin,
    category,
    itemsPath,
    onClose,
    onSaved,
    others,
    scope,
}: Pick<ILabelsScope, 'admin' | 'itemsPath' | 'scope'> & {
    category?: ILabelCategoryValues;
    onClose: () => void;
    onSaved: () => void;
    others: ILabelCategoryValues[];
}) {
    const { __ } = useI18N();
    const { getLogger } = useLogger();
    const messages = useFormMessages();
    const managedByGroup = useManagedByGroupMessage();
    const schema = useMemo(
        () => categorySchema(messages, takenNames(others, category?.id)),
        [category?.id, messages, others],
    );
    const form = useForm<CategoryFormInput, unknown, CategoryFormValues>({
        defaultValues: categoryFormValues(category),
        resolver: zodResolver(schema),
    });
    const [several, setSeveral] = useState(false);
    const name = useWatch({ control: form.control, name: 'name' });
    const short = useWatch({ control: form.control, name: 'short' });
    const color = useWatch({ control: form.control, name: 'color' });
    const sample = category?.values[0];

    const submit = async (values: CategoryFormValues) => {
        setSeveral(false);
        const patch = category ? toCategoryPatchInput(values, category) : null;
        try {
            if (category && patch) {
                if (Object.keys(patch).length > 0) {
                    await admin.updateCategory(category.id, patch);
                }
            } else {
                await admin.createCategory(toCategoryPostInput(values));
            }
            onSaved();
            onClose();
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/workspace/labels/settings:category',
            ).debug('failed to save a category', describeError(err));
            const managed = managedByGroup(err);
            if (managed) {
                form.setError('root', { message: managed });
                return;
            }
            // Only "several values" turned off: some tasks hold several.
            if (
                isConflictError(err) &&
                patch?.multiple === false &&
                patch.name === undefined &&
                patch.short === undefined
            ) {
                setSeveral(true);
                return;
            }
            if (
                !setServiceErrors(form, err, {
                    conflict: {
                        field: 'name',
                        message: __('This name or short name is already used.'),
                    },
                })
            ) {
                form.setError('root', {
                    message: __('The category could not be saved.'),
                });
            }
        }
    };

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className={cn('sm:max-w-lg')}>
                <DialogHeader>
                    <DialogTitle>
                        {category
                            ? __('Edit the category')
                            : __('New category')}
                    </DialogTitle>
                    <DialogDescription>
                        {__(
                            'Its name is the part before :: in category::value.',
                        )}
                    </DialogDescription>
                </DialogHeader>
                <Form
                    className={cn('flex', 'flex-col', 'gap-4')}
                    form={form}
                    onSubmit={submit}
                >
                    <FormRootError />
                    {several && category && (
                        <p
                            className={cn('text-destructive', 'text-sm')}
                            role="alert"
                        >
                            {scope === 'tasks'
                                ? __(
                                      'Some tasks have several values of this category: leave one on each first.',
                                  )
                                : __(
                                      'Some pages have several values of this category: leave one on each first.',
                                  )}
                            {itemsPath && (
                                <>
                                    {' '}
                                    <Link
                                        className={cn('underline')}
                                        to={itemsPath(`${category.name}::*`)}
                                    >
                                        {scope === 'tasks'
                                            ? __('See its tasks')
                                            : __('See its pages')}
                                    </Link>
                                </>
                            )}
                        </p>
                    )}
                    <div
                        className={cn(
                            'gap-3',
                            'grid',
                            'sm:grid-cols-[1fr_8rem]',
                        )}
                    >
                        <FormLabelName
                            control={form.control}
                            label={__('Name')}
                            name="name"
                            required
                            taken={takenNames(others, category?.id).names}
                        />
                        <FormLabelName
                            control={form.control}
                            label={__('Short name')}
                            name="short"
                            short
                            taken={takenNames(others, category?.id).shorts}
                        />
                    </div>
                    {name && (
                        <LabelChipPreview
                            label={{
                                category: {
                                    color: color || GREY,
                                    name,
                                    short: short || null,
                                },
                                value: {
                                    color: sample?.color ?? GREY,
                                    name: sample?.name ?? __('value'),
                                    short: sample?.short ?? null,
                                },
                            }}
                        />
                    )}
                    <FormTextarea
                        control={form.control}
                        label={__('Description')}
                        name="description"
                        rows={2}
                    />
                    <div className={cn('flex', 'flex-wrap', 'gap-4')}>
                        <FormColorPicker
                            control={form.control}
                            description={__('Empty: grey.')}
                            label={__('Color')}
                            name="color"
                        />
                        <FormField
                            control={form.control}
                            label={__('Priority')}
                            name="priority"
                        >
                            {({ field, id }) => (
                                <LabelPrioritySelect
                                    id={id}
                                    value={field.value ?? 3}
                                    onValueChange={field.onChange}
                                />
                            )}
                        </FormField>
                    </div>
                    <FormSwitch
                        control={form.control}
                        description={
                            scope === 'tasks'
                                ? __(
                                      'A task can then carry several of its values.',
                                  )
                                : __(
                                      'A page can then carry several of its values.',
                                  )
                        }
                        label={__('Several values')}
                        name="multiple"
                    />
                    <FormSubmit>
                        {category ? __('Save') : __('Create')}
                    </FormSubmit>
                </Form>
            </DialogContent>
        </Dialog>
    );
}

/** A new or existing value of a category, in a dialog. */
function ValueDialog({
    admin,
    category,
    onClose,
    onSaved,
    value,
}: Pick<ILabelsScope, 'admin'> & {
    category: ILabelCategoryValues;
    onClose: () => void;
    onSaved: () => void;
    value?: ILabelCategoryValues['values'][number];
}) {
    const { __ } = useI18N();
    const { getLogger } = useLogger();
    const messages = useFormMessages();
    const managedByGroup = useManagedByGroupMessage();
    const taken = takenNames(category.values, value?.id);
    const schema = useMemo(
        () => valueSchema(messages, takenNames(category.values, value?.id)),
        [category.values, messages, value?.id],
    );
    const form = useForm<ValueFormInput, unknown, ValueFormValues>({
        defaultValues: valueFormValues(value),
        resolver: zodResolver(schema),
    });
    const name = useWatch({ control: form.control, name: 'name' });
    const short = useWatch({ control: form.control, name: 'short' });
    const color = useWatch({ control: form.control, name: 'color' });

    const submit = async (values: ValueFormValues) => {
        try {
            if (value) {
                const patch = toValuePatchInput(values, value);
                if (Object.keys(patch).length > 0) {
                    await admin.updateValue(category.id, value.id, patch);
                }
            } else {
                await admin.createValue(category.id, toValuePostInput(values));
            }
            onSaved();
            onClose();
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/workspace/labels/settings:value',
            ).debug('failed to save a value', describeError(err));
            const managed = managedByGroup(err);
            if (managed) {
                form.setError('root', { message: managed });
                return;
            }
            if (
                !setServiceErrors(form, err, {
                    conflict: {
                        field: 'name',
                        message: __('This name or short name is already used.'),
                    },
                })
            ) {
                form.setError('root', {
                    message: __('The value could not be saved.'),
                });
            }
        }
    };

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className={cn('sm:max-w-lg')}>
                <DialogHeader>
                    <DialogTitle>
                        {value
                            ? __('Edit the value')
                            : __('New value of %s', category.name)}
                    </DialogTitle>
                    <DialogDescription>
                        {__(
                            'Its name is the part after :: in category::value.',
                        )}
                    </DialogDescription>
                </DialogHeader>
                <Form
                    className={cn('flex', 'flex-col', 'gap-4')}
                    form={form}
                    onSubmit={submit}
                >
                    <FormRootError />
                    <div
                        className={cn(
                            'gap-3',
                            'grid',
                            'sm:grid-cols-[1fr_8rem]',
                        )}
                    >
                        <FormLabelName
                            control={form.control}
                            label={__('Name')}
                            name="name"
                            required
                            taken={taken.names}
                        />
                        <FormLabelName
                            control={form.control}
                            label={__('Short name')}
                            name="short"
                            short
                            taken={taken.shorts}
                        />
                    </div>
                    {name && (
                        <LabelChipPreview
                            label={{
                                category,
                                value: {
                                    color: color || GREY,
                                    name,
                                    short: short || null,
                                },
                            }}
                        />
                    )}
                    <FormTextarea
                        control={form.control}
                        label={__('Description')}
                        name="description"
                        rows={2}
                    />
                    <FormColorPicker
                        control={form.control}
                        description={__('Empty: grey.')}
                        label={__('Color')}
                        name="color"
                    />
                    <FormSubmit>{value ? __('Save') : __('Create')}</FormSubmit>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
