import { createContext, useContext } from 'react';

import type {
    DocsItemAction,
    IDocsItem,
} from '@busypeople/lib/documents/item-actions';

/** The actions on folders and pages, shared by their menus. */
export interface IDocsActions {
    /** Creates a page or folder in a folder (null: at the root). */
    create: (kind: 'document' | 'folder', parent: null | string) => void;
    /** Imports a Markdown or HTML file as a page, in a folder (null: the root). */
    importPage: (parent: null | string) => void;
    /** Opens the page labels' settings. */
    manageLabels: () => void;
    /** Runs an action on a folder or page (opens its dialog…). */
    run: (item: IDocsItem, action: DocsItemAction) => void;
}

export const DocsActionsContext = createContext<IDocsActions>({
    create: () => undefined,
    importPage: () => undefined,
    manageLabels: () => undefined,
    run: () => undefined,
});
DocsActionsContext.displayName = '@busypeople/app/docs-actions';

/** The actions on folders and pages, from a menu in the documents area. */
export function useDocsActions(): IDocsActions {
    return useContext(DocsActionsContext);
}
