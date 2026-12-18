/** A day, in milliseconds. */
const DAY_MS = 86_400_000;

/**
 * Whole days before a trashed page or folder is deleted for good, kept
 * `retentionDays` after it was trashed: 0 when it's due (the hourly job
 * takes it soon). Null for a date that can't be read.
 */
export function daysBeforePurge(
    trashedAt: string,
    retentionDays: number,
    now: number = Date.now(),
): null | number {
    const at = Date.parse(trashedAt);
    if (Number.isNaN(at)) return null;
    const left = at + retentionDays * DAY_MS - now;
    return Math.max(0, Math.ceil(left / DAY_MS));
}

/** Items deleted for good in one call, at most, of each kind. */
const PURGE_BATCH = 100;

/**
 * The calls deleting these pages and folders for good: up to
 * {@link PURGE_BATCH} of each per call.
 */
export function purgeBatches(
    documents: readonly string[],
    folders: readonly string[],
    size = PURGE_BATCH,
): { documents: string[]; folders: string[] }[] {
    const calls = Math.ceil(Math.max(documents.length, folders.length) / size);
    return Array.from({ length: calls }, (_, i) => ({
        documents: documents.slice(i * size, (i + 1) * size),
        folders: folders.slice(i * size, (i + 1) * size),
    }));
}

/** A trashed page or folder, where it was. */
export interface ITrashEntry {
    id: string;
    kind: 'document' | 'folder';
    /** The folder holding it (a page's home, a folder's parent). */
    parent: null | string;
}

/** A trash entry placed: its depth, and the trashed folder above it. */
export interface ITrashPlace<T extends ITrashEntry> {
    /** Trashed folders above it, listed too. */
    depth: number;
    entry: T;
    /** The nearest trashed folder holding it, listed too; null at the top. */
    under: null | string;
}

/**
 * The trash as a tree: each trashed folder followed by what's under it
 * that's in the trash too (pages trashed before it, folders inside), in
 * the given order at each level. Deleting a folder for good takes them.
 */
export function trashTree<T extends ITrashEntry>(
    entries: readonly T[],
): ITrashPlace<T>[] {
    const folders = new Set(
        entries.filter((e) => e.kind === 'folder').map((e) => e.id),
    );
    const children = new Map<null | string, T[]>();
    for (const entry of entries) {
        // Its folder in the trash (and not itself, a folder's own id).
        const under =
            entry.parent &&
            folders.has(entry.parent) &&
            entry.parent !== entry.id
                ? entry.parent
                : null;
        children.set(under, [...(children.get(under) ?? []), entry]);
    }
    const out: ITrashPlace<T>[] = [];
    const seen = new Set<string>();
    const walk = (under: null | string, depth: number) => {
        for (const entry of children.get(under) ?? []) {
            const key = `${entry.kind}:${entry.id}`;
            if (seen.has(key)) continue;
            seen.add(key);
            out.push({ depth, entry, under });
            if (entry.kind === 'folder') walk(entry.id, depth + 1);
        }
    };
    walk(null, 0);
    // In a loop of folders (shouldn't be): at the top still.
    for (const entry of entries) {
        if (!seen.has(`${entry.kind}:${entry.id}`)) {
            out.push({ depth: 0, entry, under: null });
        }
    }
    return out;
}

/** The entries under a trashed folder, at any depth (as placed). */
export function trashDescendants<T extends ITrashEntry>(
    places: readonly ITrashPlace<T>[],
    folder: string,
): T[] {
    const below = new Set([folder]);
    const out: T[] = [];
    for (const place of places) {
        if (place.under && below.has(place.under)) {
            out.push(place.entry);
            if (place.entry.kind === 'folder') below.add(place.entry.id);
        }
    }
    return out;
}
