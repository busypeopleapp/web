import * as React from 'react';

import { labelText } from '@busypeople/lib/labels/display';
import { sameLabelName } from '@busypeople/lib/labels/names';
import type {
    IItemLabel,
    ILabelCategoryValues,
} from '@busypeople/lib/labels/types';
import { LabelChip, LabelChips } from '@busypeople/ui/components/label-chip';
import { LabelValuePicker } from '@busypeople/ui/components/label-value-picker';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@busypeople/ui/components/select';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

/** The most labels an item holds (the server's limit). */
const ITEM_LABELS_MAX = 50;

/** The single-value select's "None" entry (no value has this id). */
const NONE = '__none__';

interface ILabelFieldsProps {
    /** Changes them; else they're only shown (always in a read-only workspace). */
    canEdit: boolean;
    /** The scope's categories with their values, by priority. */
    categories: ILabelCategoryValues[];
    className?: string;
    /** The item's labels, as the API gives them. */
    labels: IItemLabel[];
    /** Its labels changed: all its value ids, to save at once. */
    onChange: (valueIds: string[]) => void;
}

/**
 * An item's labels as properties: one row per category, by priority. A
 * single-value category is a select (with "None"); one taking several is a
 * multi-select. Values keep their order. Not editable, only the categories
 * set are shown. Adding stops at 50 labels.
 */
function LabelFields({
    canEdit: canEditProp,
    categories,
    className,
    labels,
    onChange,
}: ILabelFieldsProps) {
    const { __, __p } = useI18N();
    // Only shown in a read-only workspace.
    const { readOnly } = useWorkspaceState();
    const canEdit = canEditProp && !readOnly;
    const ids = labels.map((l) => l.id);
    const full = ids.length >= ITEM_LABELS_MAX;
    /** The item's value ids once a category's are replaced by these. */
    const replace = (category: ILabelCategoryValues, valueIds: string[]) => {
        const others = labels
            .filter((l) => l.category.id !== category.id)
            .map((l) => l.id);
        onChange([...others, ...valueIds]);
    };

    return (
        <div
            aria-label={__p('labels', 'Labels')}
            className={cn('flex', 'flex-col', 'gap-4', className)}
            data-slot="label-fields"
            role="group"
        >
            {categories.map((category) => {
                const own = labels.filter((l) => l.category.id === category.id);
                if (!canEdit && own.length === 0) return null;
                const labelId = `label-field-${category.id}`;
                let field: React.ReactNode;
                if (!canEdit) {
                    field = <LabelChips fit labels={own} />;
                } else if (category.multiple) {
                    field = (
                        <LabelValuePicker
                            category={category}
                            full={full}
                            label={category.name}
                            multiple
                            selected={own.map((l) => l.value.name)}
                            onChange={(names) =>
                                replace(
                                    category,
                                    category.values
                                        .filter((v) =>
                                            names.some((n) =>
                                                sameLabelName(n, v.name),
                                            ),
                                        )
                                        .map((v) => v.id),
                                )
                            }
                        />
                    );
                } else {
                    const current = own[0]?.value.id ?? NONE;
                    field = (
                        <Select
                            // Setting one from none would pass the limit.
                            disabled={full && current === NONE}
                            value={current}
                            onValueChange={(id) =>
                                replace(category, id === NONE ? [] : [id])
                            }
                        >
                            <SelectTrigger
                                aria-labelledby={labelId}
                                className={cn('h-8', 'min-w-0')}
                                title={own[0] && labelText(own[0])}
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value={NONE}>
                                    <span
                                        className={cn('text-muted-foreground')}
                                    >
                                        {__p('label-value', 'None')}
                                    </span>
                                </SelectItem>
                                {category.values.map((v) => (
                                    <SelectItem key={v.id} value={v.id}>
                                        <LabelChip
                                            fit
                                            label={{ category, value: v }}
                                        />
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    );
                }
                return (
                    <div
                        className={cn('flex', 'flex-col', 'gap-1')}
                        data-slot="label-field"
                        key={category.id}
                    >
                        <span
                            className={cn(
                                'font-medium',
                                'text-muted-foreground',
                                'text-xs',
                            )}
                            id={labelId}
                            title={category.description ?? undefined}
                        >
                            {category.name}
                        </span>
                        <div className={cn('flex', 'items-center', 'min-h-7')}>
                            {field}
                        </div>
                    </div>
                );
            })}
            {canEdit && full && (
                <p className={cn('text-muted-foreground', 'text-xs')}>
                    {__('An item holds at most 50 labels.')}
                </p>
            )}
        </div>
    );
}

export { LabelFields };
