/** A category or value as shown: its name, short name and color. */
export interface ILabelSide {
    color: string;
    name: string;
    /** Up to 5 characters, for tight places; null: none. */
    short: null | string;
}

/** A label as shown: its category's side and its value's. */
export interface ILabelShown {
    category: ILabelSide;
    value: ILabelSide;
}

/** One side's text: its short name in tight places, when it has one. */
export function labelSideText(side: ILabelSide, compact: boolean): string {
    return compact && side.short ? side.short : side.name;
}

/**
 * A label written `category::value`: the names, or in tight places
 * (`compact`) each side's short name where it has one.
 */
export function labelText(label: ILabelShown, compact = false): string {
    return `${labelSideText(label.category, compact)}::${labelSideText(label.value, compact)}`;
}
