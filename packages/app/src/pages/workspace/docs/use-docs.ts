import { createContext, useCallback, useContext } from 'react';

import { levelKey } from '@busypeople/lib/documents/events';
import useI18N from '@busypeople/ui/hooks/i18n/use';

/** Live changes so far, by key (a tree level's, an item's). */
export type DocsChanges = ReadonlyMap<string, number>;

/** The key of a tree level's changes; null: the root. */
export const levelChange = (folder: null | string) =>
    `level:${levelKey(folder)}`;

/** The key of changes to what's shared with the user. */
export const SHARED_CHANGE = 'shared';

/** The key of changes to the workspace's page labels. */
export const LABELS_CHANGE = 'labels';

/** The key of a folder's or page's changes. */
export const itemChange = (id: string) => `item:${id}`;

/**
 * How many changes touched these keys: a dependency for what reads them,
 * so it reads again on each.
 */
export function changeCount(changes: DocsChanges, keys: string[]): number {
    return keys.reduce((sum, key) => sum + (changes.get(key) ?? 0), 0);
}

/** What the documents area shares with its pages. */
export interface IDocsContext {
    /** Live changes so far, by key: see `changeCount`. */
    changes: DocsChanges;
    /** Reads the tree again, after a change. */
    refresh: () => void;
    /** Opens these folders in the tree (a page's ancestors…). */
    reveal: (folderIds: string[]) => void;
    /** Bumped on each refresh: a dependency for what reads documents. */
    round: number;
}

/** What the documents area shares: its pages, and its tree beside. */
export const DocsContext = createContext<IDocsContext>({
    changes: new Map(),
    refresh: () => undefined,
    reveal: () => undefined,
    round: 0,
});
DocsContext.displayName = '@busypeople/app/docs';

/** The documents area's tree controls, from a page or the tree. */
export function useDocs(): IDocsContext {
    return useContext(DocsContext);
}

/** A folder's name to show: the projects' and integrations', translated. */
export function useFolderName() {
    const { __p } = useI18N();
    return useCallback(
        (folder: { name: string; system?: string }) =>
            folder.system === 'projects'
                ? __p('documents-folder', 'Projects')
                : folder.system === 'integrations'
                  ? __p('documents-folder', 'Integrations')
                  : folder.name,
        [__p],
    );
}

/** A page's link. */
export const documentPath = (id: string) => `/docs/${id}`;

/** The query parameter opening a page to read only, even for an editor. */
export const READ_ONLY = 'readonly';

/**
 * A page opened to read only, in the documents (a project's too): the
 * pages to read first, shared links to read. An editor switches to
 * editing from its header.
 */
export const readOnlyPath = (id: string) => `${documentPath(id)}?${READ_ONLY}`;

/** A folder's link. */
export const folderPath = (id: string) => `/docs/folders/${id}`;
