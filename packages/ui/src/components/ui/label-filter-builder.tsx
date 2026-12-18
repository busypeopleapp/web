import * as React from 'react';

import type { ILabelTerm, LabelFilterOp } from '@busypeople/lib/labels/filter';
import { sameLabelName } from '@busypeople/lib/labels/names';
import type { ILabelCategoryValues } from '@busypeople/lib/labels/types';
import { Button } from '@busypeople/ui/components/button';
import { LabelValuePicker } from '@busypeople/ui/components/label-value-picker';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@busypeople/ui/components/select';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Plus, X } from 'lucide-react';

const OPS: LabelFilterOp[] = ['is', 'any', 'none', 'set', 'unset'];

/** Whether an operator takes values, and how many. */
const takes = (op: LabelFilterOp): 'many' | 'none' | 'one' =>
    op === 'is' ? 'one' : op === 'any' || op === 'none' ? 'many' : 'none';

/** A chip's values once its operator changes: what still fits. */
function valuesFor(op: LabelFilterOp, values: string[]): string[] {
    const kind = takes(op);
    if (kind === 'none') return [];
    return kind === 'one' ? values.slice(0, 1) : values;
}

interface ILabelFilterBuilderProps {
    /** The scope's categories with their values, by priority. */
    categories: ILabelCategoryValues[];
    /** The filter's chips (an AND of terms). */
    chips: ILabelTerm[];
    className?: string;
    onChange: (chips: ILabelTerm[]) => void;
}

/**
 * Label filters, one per line, all to be met: each a category, how
 * (is, is any of, is none of, is set, is not set) and its values. "Add a
 * filter" starts one on a category.
 */
function LabelFilterBuilder({
    categories,
    chips,
    className,
    onChange,
}: ILabelFilterBuilderProps) {
    const { __, __p } = useI18N();
    const [adding, setAdding] = React.useState(0);
    const opLabel: Record<LabelFilterOp, string> = {
        any: __p('label-filter', 'is any of'),
        is: __p('label-filter', 'is'),
        none: __p('label-filter', 'is none of'),
        set: __p('label-filter', 'is set'),
        unset: __p('label-filter', 'is not set'),
    };
    const find = (name: string) =>
        categories.find((c) => sameLabelName(c.name, name));
    const update = (index: number, chip: ILabelTerm) =>
        onChange(chips.map((c, i) => (i === index ? chip : c)));
    const start = (name: string) => {
        const category = find(name);
        if (!category) return;
        onChange([
            ...chips,
            {
                category: category.name,
                kind: 'term',
                op: category.multiple ? 'any' : 'is',
                values: [],
            },
        ]);
        // A new "Add a filter" select, back to its placeholder.
        setAdding((n) => n + 1);
    };

    return (
        <div
            aria-label={__('Label filters')}
            // One filter per line, "Add a filter" below them.
            className={cn(
                'flex',
                'flex-col',
                'gap-2',
                'items-start',
                'min-w-0',

                className,
            )}
            data-slot="label-filter-builder"
            role="group"
        >
            {chips.map((chip, index) => {
                const category = find(chip.category);
                const kind = takes(chip.op);
                return (
                    <div
                        aria-label={__('Filter on %s', chip.category)}
                        className={cn(
                            'bg-background',
                            'border',
                            'flex',
                            'gap-0.5',
                            'h-8',
                            'items-center',
                            'max-w-full',
                            'min-w-0',
                            'pl-0.5',
                            'rounded-md',

                            // With values: the whole line, to show them.
                            kind !== 'none' && 'w-full',
                        )}
                        data-slot="label-filter-chip"

                        key={index}
                        role="group"
                    >
                        <Select
                            value={category?.name ?? chip.category}
                            onValueChange={(name) =>
                                update(index, {
                                    ...chip,
                                    category: name,
                                    values: [],
                                })
                            }
                        >
                            <SelectTrigger
                                aria-label={__p('label-filter', 'Category')}
                                className={cn(
                                    'border-0',
                                    'font-medium',
                                    'gap-1',
                                    'h-7',
                                    'px-2',
                                    'shadow-none',
                                    'shrink-0',
                                    'w-auto',
                                )}
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {!category && (
                                    <SelectItem value={chip.category}>
                                        {chip.category}
                                    </SelectItem>
                                )}
                                {categories.map((c) => (
                                    <SelectItem key={c.id} value={c.name}>
                                        {c.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <Select
                            value={chip.op}
                            onValueChange={(value) => {
                                const op = value as LabelFilterOp;
                                update(index, {
                                    ...chip,
                                    op,
                                    values: valuesFor(op, chip.values),
                                });
                            }}
                        >
                            <SelectTrigger
                                aria-label={__p('label-filter', 'Condition')}
                                className={cn(
                                    'border-0',
                                    'gap-1',
                                    'h-7',
                                    'px-2',
                                    'shadow-none',
                                    'shrink-0',
                                    'text-muted-foreground',
                                    'w-auto',
                                )}
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {OPS.map((op) => (
                                    <SelectItem key={op} value={op}>
                                        {opLabel[op]}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        {kind !== 'none' && category && (
                            <LabelValuePicker
                                category={category}
                                inline
                                label={__p('label-filter', 'Values')}
                                multiple={kind === 'many'}
                                selected={chip.values}
                                onChange={(values) =>
                                    update(index, { ...chip, values })
                                }
                            />
                        )}
                        <Button
                            aria-label={__('Remove this filter')}
                            className={cn('shrink-0', 'size-7')}
                            size="icon"
                            title={__('Remove this filter')}
                            type="button"
                            variant="ghost"
                            onClick={() =>
                                onChange(chips.filter((_, i) => i !== index))
                            }
                        >
                            <X />
                        </Button>
                    </div>
                );
            })}
            {categories.length > 0 && (
                <Select key={adding} onValueChange={start}>
                    <SelectTrigger
                        aria-label={__('Add a filter')}
                        className={cn(
                            'border-dashed',
                            'h-8',
                            'text-muted-foreground',
                            'w-auto',
                        )}
                    >
                        {/* One line: the trigger wraps its content. */}
                        <SelectValue
                            placeholder={
                                <span
                                    className={cn(
                                        'flex',
                                        'gap-1.5',
                                        'items-center',
                                    )}
                                >
                                    <Plus
                                        aria-hidden
                                        className={cn('shrink-0', 'size-3.5')}
                                    />
                                    {__('Add a filter')}
                                </span>
                            }
                        />
                    </SelectTrigger>
                    <SelectContent>
                        {categories.map((c) => (
                            <SelectItem key={c.id} value={c.name}>
                                {c.name}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            )}
        </div>
    );
}

export { LabelFilterBuilder };
