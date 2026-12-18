/**
 * The labels as the API gives them (until the generated client has them):
 * categories by priority, values by position, colors resolved.
 */

/** A category, as an item's label carries it. */
export interface ILabelCategory {
    /** Resolved: grey when unset. */
    color: string;
    id: string;
    /** Several values on one item. */
    multiple: boolean;
    name: string;
    /** 0 (highest) to 5 (lowest). */
    priority: number;
    /**
     * A task category's owner: its project, or the project's group (read
     * only in the project). Absent for page categories.
     */
    scope?: 'group' | 'project';
    short: null | string;
}

/** A value of a category. */
export interface ILabelValue {
    /** Resolved: grey when unset. */
    color: string;
    id: string;
    name: string;
    /** Its order in its category. */
    position: number;
    short: null | string;
}

/** One of an item's labels; `id` is the value's. */
export interface IItemLabel {
    category: ILabelCategory;
    id: string;
    value: ILabelValue;
}

/** A category with its values, as the label lists give them. */
export interface ILabelCategoryValues extends ILabelCategory {
    description?: null | string;
    /** With counts: the items leaving it unset. */
    unset_count?: null | number;
    values: (ILabelValue & {
        /** With counts: the items carrying it. */
        count?: null | number;
        description?: null | string;
    })[];
}
