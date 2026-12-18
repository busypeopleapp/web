import type {
    IItemLabel,
    ILabelCategoryValues,
} from '@busypeople/lib/labels/types';

/**
 * An item's labels from their value ids, in display order (the categories'
 * order, then their values'): ids of values no longer there (deleted, not
 * loaded yet) are left out.
 */
export function itemLabelsOf(
    ids: readonly string[],
    categories: readonly ILabelCategoryValues[],
): IItemLabel[] {
    const wanted = new Set(ids);
    return categories.flatMap((category) =>
        category.values
            .filter((value) => wanted.has(value.id))
            .map((value) => ({ category, id: value.id, value })),
    );
}

/** These value ids in display order, those no longer there left out. */
export function knownLabelIds(
    ids: readonly string[],
    categories: readonly ILabelCategoryValues[],
): string[] {
    return itemLabelsOf(ids, categories).map((label) => label.id);
}

/** A value's names, to write it in a filter. */
export interface ILabelNames {
    category: string;
    value: string;
}

/** Each value's names, by value id: to turn ids into a filter. */
export function labelNamesById(
    categories: readonly ILabelCategoryValues[],
): Map<string, ILabelNames> {
    return new Map(
        categories.flatMap((category) =>
            category.values.map(
                (value) =>
                    [
                        value.id,
                        { category: category.name, value: value.name },
                    ] as const,
            ),
        ),
    );
}
