/** What the palette lists as recently opened. */
export type RecentKind = 'chat' | 'document' | 'project' | 'task';

/** A place opened lately, as the palette shows it. */
export interface IRecentItem {
    /** Where it opens. */
    href: string;
    /** Unique for its kind (a task: its id). */
    id: string;
    kind: RecentKind;
    label: string;
    /** Beside it: the project of a task, a "#128". */
    meta?: string;
}

/** How many the palette keeps. */
const RECENT_LIMIT = 8;

/**
 * The list once `item` is opened: first, without its older place, and no
 * longer than `limit`.
 */
export function pushRecent(
    list: readonly IRecentItem[],
    item: IRecentItem,
    limit = RECENT_LIMIT,
): IRecentItem[] {
    return [
        item,
        ...list.filter((i) => i.kind !== item.kind || i.id !== item.id),
    ].slice(0, limit);
}

/** A stored list, its unreadable entries left out. */
export function parseRecent(value: unknown): IRecentItem[] {
    if (!Array.isArray(value)) return [];
    return value.filter(
        (i): i is IRecentItem =>
            typeof i === 'object' &&
            i !== null &&
            ['chat', 'document', 'project', 'task'].includes(
                (i as IRecentItem).kind,
            ) &&
            typeof (i as IRecentItem).id === 'string' &&
            typeof (i as IRecentItem).href === 'string' &&
            typeof (i as IRecentItem).label === 'string',
    );
}
