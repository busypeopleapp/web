import {
    type AccessLevel,
    hasAccess,
    holdsSystemFolders,
} from '@busypeople/lib/documents/access';

/** A folder or page, as the actions on it need it. */
export interface IDocsItem {
    access: AccessLevel;
    id: string;
    kind: 'document' | 'folder';
    name: string;
    /** A page's home folder, a folder's parent; null: the root. */
    parent: null | string;
    /** An archived project's folder: nothing in it changes. */
    readOnly?: boolean;
    /**
     * `projects`, `project`, `integrations` or `integration`: the system
     * folders stay where they are.
     */
    system?: string;
    /** In the trash: only its access can be looked at. */
    trashed?: boolean;
}

/** What can be done on a folder or page, from its menus. */
export type DocsItemAction =
    | 'access'
    | 'copy-link'
    | 'export'
    | 'import'
    | 'move'
    | 'new-document'
    | 'new-folder'
    | 'rename'
    | 'trash';

/**
 * The actions the user's access allows on a folder or page, in menu order:
 * adding (or importing) into a folder and renaming from the edit level, moving and
 * trashing from manage (never a system folder), its access always; a
 * page exported by whoever sees it.
 */
export function itemActions(
    item: IDocsItem,
    /** The workspace's switches (its plan): off, their actions left out. */
    features: { exports?: boolean; imports?: boolean } = {},
): DocsItemAction[] {
    const live = !item.trashed && !item.readOnly;
    const canEdit = live && hasAccess(item.access, 'edit');
    const canManage = live && hasAccess(item.access, 'manage');
    const fixed = !!item.system;
    const actions: DocsItemAction[] = [];
    if (item.kind === 'folder' && canEdit && !holdsSystemFolders(item)) {
        actions.push('new-document', 'new-folder');
        if (features.imports !== false) actions.push('import');
    }
    if (canEdit && !fixed) actions.push('rename');
    actions.push('access');
    if (canManage && !fixed) actions.push('move');
    actions.push('copy-link');
    if (
        item.kind === 'document' &&
        !item.trashed &&
        features.exports !== false
    ) {
        actions.push('export');
    }
    if (canManage && !fixed) actions.push('trash');
    return actions;
}
