import * as React from 'react';

import {
    chipsLabelFilter,
    type ILabelTerm,
    labelFilterChipsOf,
    printLabelFilter,
    toggleFacetUnset,
    toggleFacetValue,
} from '@busypeople/lib/labels/filter';
import { sameLabelName } from '@busypeople/lib/labels/names';
import type { ILabelCategoryValues } from '@busypeople/lib/labels/types';
import { LabelChip } from '@busypeople/ui/components/label-chip';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

/** A count, or nothing while counts aren't known. */
function Count({ value }: { value?: null | number }) {
    if (value === undefined || value === null) return null;
    return (
        <span
            className={cn(
                'ml-auto',
                'tabular-nums',
                'text-muted-foreground',
                'text-xs',
            )}
        >
            {value}
        </span>
    );
}

interface ILabelFacetsProps {
    /** The scope's categories with their values and counts. */
    categories: ILabelCategoryValues[];
    className?: string;
    /** A new expression to filter on ('' for none). */
    onChange: (expression: string) => void;
    /** The expression filtered on; '' for none. */
    value: string;
}

/**
 * A side panel to filter by clicking: each category with its values and
 * how many items carry them, then "Not set". A value clicked joins (or
 * leaves) its category's "is any of" condition; "Not set" toggles "is not
 * set". When the filter says more than conditions joined by "and" (typed
 * as text), it's only shown.
 */
function LabelFacets({
    categories,
    className,
    onChange,
    value,
}: ILabelFacetsProps) {
    const { __, __p } = useI18N();
    const chips = labelFilterChipsOf(value);
    const apply = (next: ILabelTerm[]) =>
        onChange(printLabelFilter(chipsLabelFilter(next)));
    const has = (category: string, name: string) =>
        !!chips?.some(
            (c) =>
                sameLabelName(c.category, category) &&
                (c.op === 'any' || c.op === 'is') &&
                c.values.some((v) => sameLabelName(v, name)),
        );
    const unset = (category: string) =>
        !!chips?.some(
            (c) => sameLabelName(c.category, category) && c.op === 'unset',
        );
    const item = cn(
        'cursor-pointer',
        'disabled:cursor-default',
        'disabled:opacity-60',
        'flex',
        'gap-2',
        'hover:bg-accent',
        'items-center',
        'px-2',
        'py-1',
        'rounded-sm',
        'text-left',
        'w-full',
    );

    return (
        <nav
            aria-label={__('Filter by label')}
            className={cn(
                'flex',
                'flex-col',
                'gap-4',
                'text-sm',

                className,
            )}
            data-slot="label-facets"
        >
            {!chips && (
                <p className={cn('text-muted-foreground', 'text-xs')}>
                    {__(
                        'The filter is written as text: edit it there, or clear it to click here.',
                    )}
                </p>
            )}
            {categories.map((category) => (
                <section
                    aria-labelledby={`facet-${category.id}`}
                    className={cn('flex', 'flex-col', 'gap-0.5')}
                    key={category.id}
                >
                    <h3
                        className={cn(
                            'font-medium',
                            'px-2',
                            'text-muted-foreground',
                            'text-xs',
                        )}
                        id={`facet-${category.id}`}
                    >
                        {category.name}
                    </h3>
                    {category.values.map((v) => {
                        const on = has(category.name, v.name);
                        return (
                            <button
                                aria-pressed={on}
                                className={cn(item, on && 'bg-accent')}
                                disabled={!chips}
                                key={v.id}
                                type="button"
                                onClick={() =>
                                    chips &&
                                    apply(
                                        toggleFacetValue(
                                            chips,
                                            category.name,
                                            v.name,
                                        ),
                                    )
                                }
                            >
                                <LabelChip
                                    compact
                                    label={{ category, value: v }}
                                />
                                <Count value={v.count} />
                            </button>
                        );
                    })}
                    <button
                        aria-label={__('%s not set', category.name)}
                        aria-pressed={unset(category.name)}
                        className={cn(
                            item,
                            'italic',
                            'text-muted-foreground',

                            unset(category.name) && 'bg-accent',
                        )}
                        disabled={!chips}
                        type="button"
                        onClick={() =>
                            chips &&
                            apply(toggleFacetUnset(chips, category.name))
                        }
                    >
                        {__p('label-facet', 'Not set')}
                        <Count value={category.unset_count} />
                    </button>
                </section>
            ))}
        </nav>
    );
}

export { LabelFacets };
