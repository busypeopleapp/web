/**
 * Moves in the documents tree: what dropping a folder or page on a row of
 * the tree asks of the server, if anything.
 */

/** Where a dragged item lands, around or on a row. */
export type DropPosition = 'after' | 'before' | 'into';

/** A folder or page being dragged. */
export interface IDragItem {
    id: string;
    /** A page linked into the folder listed (its home elsewhere). */
    isLink: boolean;
    kind: 'document' | 'folder';
    /** The folder it's listed in; null: the root. */
    parent: null | string;
}

/** The row dropped on. */
export interface IDropRow {
    /** A folder the user can add to (edit, not archived). */
    canAddInto: boolean;
    id: string;
    kind: 'document' | 'folder';
    /** The folder it's listed in; null: the root. */
    parent: null | string;
    /** The user can add to the folder it's listed in (the root: always). */
    parentCanAdd: boolean;
}

/** What to ask the server, by route. */
export type MoveRequest =
    | {
          after?: string;
          before?: string;
          /** The new home; null: the root. */
          folder: null | string;
          id: string;
          kind: 'document';
      }
    | {
          after?: string;
          before?: string;
          id: string;
          kind: 'folder';
          /** The new parent; null: the root. */
          parent: null | string;
      }
    | {
          after?: string;
          before?: string;
          /** The folder the link is in, reordered there only. */
          folder: string;
          id: string;
          kind: 'link';
      };

/**
 * Where a row of this height is dropped on, from the pointer's offset from
 * its top: a folder takes items in its middle half, otherwise the item goes
 * before or after it.
 */
export function dropPosition(
    kind: IDropRow['kind'],
    offset: number,
    height: number,
): DropPosition {
    const ratio = height > 0 ? offset / height : 0;
    if (kind === 'folder') {
        if (ratio < 0.25) return 'before';
        if (ratio > 0.75) return 'after';
        return 'into';
    }
    return ratio < 0.5 ? 'before' : 'after';
}

/**
 * The move a drop asks for, or null when it can't be done: on itself, into
 * a folder the user can't add to, or a link taken out of its folder (a link
 * is only reordered).
 */
export function moveFor(
    item: IDragItem,
    row: IDropRow,
    position: DropPosition,
): MoveRequest | null {
    if (row.id === item.id && row.kind === item.kind) return null;

    if (item.isLink) {
        // Reordered among the pages of its folder, nothing else.
        if (
            position === 'into' ||
            row.kind !== 'document' ||
            row.parent !== item.parent ||
            item.parent === null ||
            !row.parentCanAdd
        ) {
            return null;
        }
        return {
            ...beside(position, row.id),
            folder: item.parent,
            id: item.id,
            kind: 'link',
        };
    }

    if (position === 'into') {
        if (row.kind !== 'folder' || !row.canAddInto) return null;
        return item.kind === 'document'
            ? { folder: row.id, id: item.id, kind: 'document' }
            : { id: item.id, kind: 'folder', parent: row.id };
    }

    if (!row.parentCanAdd) return null;
    // Next to a sibling of its kind; else last in that folder (folders are
    // listed before pages).
    const anchor = row.kind === item.kind ? beside(position, row.id) : {};
    return item.kind === 'document'
        ? { ...anchor, folder: row.parent, id: item.id, kind: 'document' }
        : { ...anchor, id: item.id, kind: 'folder', parent: row.parent };
}

/** The sibling an item goes right before or right after. */
function beside(
    position: Exclude<DropPosition, 'into'>,
    id: string,
): { after?: string; before?: string } {
    return position === 'before' ? { before: id } : { after: id };
}
