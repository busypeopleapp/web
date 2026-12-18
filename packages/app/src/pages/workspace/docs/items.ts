import type { IDocsItem } from '@busypeople/lib/documents/item-actions';
import type {
    DocumentsDocumentDetailsOutput,
    DocumentsTreeOutput,
    DocumentsTreeDocumentOutput,
} from '@busypeople/server/client/api';

import { Folder, FolderKanban } from 'lucide-react';

type TreeFolderItem = DocumentsTreeOutput['folders'][number];

/** A tree's folder, for its actions. */
export function folderItem(
    folder: Pick<
        TreeFolderItem,
        'access' | 'id' | 'parent' | 'read_only' | 'system' | 'trashed_at'
    >,
    name: string,
): IDocsItem {
    return {
        access: folder.access,
        id: folder.id,
        kind: 'folder',
        name,
        parent: folder.parent,
        readOnly: folder.read_only,
        system: folder.system,
        trashed: !!folder.trashed_at,
    };
}

/** A tree's page, for its actions: its home folder is its parent. */
export function documentItem(
    document: Pick<
        DocumentsDocumentDetailsOutput | DocumentsTreeDocumentOutput,
        'access' | 'folder' | 'id' | 'trashed_at'
    >,
    name: string,
): IDocsItem {
    return {
        access: document.access,
        id: document.id,
        kind: 'document',
        name,
        parent: document.folder,
        trashed: !!document.trashed_at,
    };
}

/** A folder's icon: a project's folder is told apart, as in the lists. */
export function folderIcon(folder: { system?: null | string }) {
    return folder.system ? FolderKanban : Folder;
}
