import { type ReactNode, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';

import {
    DocsActionsContext,
    type IDocsActions,
} from '@busypeople/app/pages/workspace/docs/actions-context';
import { ExportDialog } from '@busypeople/app/pages/workspace/docs/export';
import { FolderPickerDialog } from '@busypeople/app/pages/workspace/docs/folder-picker';
import { ImportDialog } from '@busypeople/app/pages/workspace/docs/import';
import { NameDialog } from '@busypeople/app/pages/workspace/docs/name-dialog';
import {
    type ITrashedState,
    NewItemDialog,
    TrashDialog,
} from '@busypeople/app/pages/workspace/docs/parts';
import { ShareDialog } from '@busypeople/app/pages/workspace/docs/share-dialog';
import {
    changeCount,
    documentPath,
    folderPath,
    itemChange,
    useDocs,
    useFolderName,
} from '@busypeople/app/pages/workspace/docs/use-docs';
import usePlatform from '@busypeople/app/platform/use';
import type {
    DocsItemAction,
    IDocsItem,
} from '@busypeople/lib/documents/item-actions';
import { describeError } from '@busypeople/lib/error/describe';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

import { toast } from 'sonner';

/** What's open: an action's dialog, or a creation. */
type Opened =
    | { action: DocsItemAction; item: IDocsItem; kind: 'item' }
    | { kind: 'create'; parent: null | string; what: 'document' | 'folder' }
    | { kind: 'import'; parent: null | string };

/** A folder's or page's link. */
const itemPath = (item: IDocsItem) =>
    item.kind === 'document' ? documentPath(item.id) : folderPath(item.id);

/** What the access dialog needs beyond the item. */
interface IAccessDetails {
    owners?: string[];
    parented: boolean;
    path: { id: string; name: string; system?: string }[];
    system?: string;
}

/**
 * Who can see a folder or page: its details read (owners, folders it
 * inherits from) while the dialog is open.
 */
function AccessDialog({
    item,
    onClose,
}: {
    item: IDocsItem;
    onClose: () => void;
}) {
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const { changes, refresh } = useDocs();
    const folderName = useFolderName();
    const workspaceId = workspace?.id ?? '';
    const details = useAPIQuery<IAccessDetails>(
        async () =>
            item.kind === 'document'
                ? {
                      data: await Promise.all([
                          api.documentsDocumentIdGet(workspaceId, item.id),
                          api.documentsDocumentIdPathGet(workspaceId, item.id),
                      ]).then(([doc, path]) => ({
                          owners: doc.data.owners,
                          parented: doc.data.folder !== null,
                          path: path.data.list,
                      })),
                  }
                : {
                      data: await Promise.all([
                          api.documentsFoldersFolderIdGet(workspaceId, item.id),
                          api.documentsFoldersFolderIdPathGet(
                              workspaceId,
                              item.id,
                          ),
                      ]).then(([folder, path]) => ({
                          parented: folder.data.parent !== null,
                          path: path.data.list,
                          system: folder.data.system,
                      })),
                  },
        [api, item.id, item.kind, workspaceId],
        '@busypeople/app/pages/workspace/docs/actions:access',
    );
    const folderNames = useMemo(
        () =>
            new Map(
                (details.data?.path ?? []).map((f) => [f.id, folderName(f)]),
            ),
        [details.data, folderName],
    );
    if (!details.data) return null;
    return (
        <ShareDialog
            folderNames={folderNames}
            open
            target={{
                id: item.id,
                kind: item.kind,
                name: item.name,
                owners: details.data.owners,
                parented: details.data.parented,
                system: details.data.system,
            }}
            version={changeCount(changes, [itemChange(item.id)])}
            onChanged={refresh}
            onOpenChange={(open) => !open && onClose()}
        />
    );
}

/**
 * Runs the actions on folders and pages for the menus of the documents
 * area (the tree's, a page's, a folder's): their dialogs, then the tree
 * read again. Trashing what's open leads to its folder.
 */
export function DocsActionsProvider({ children }: { children: ReactNode }) {
    const { __ } = useI18N();
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const { pageURL } = usePlatform();
    const { getLogger } = useLogger();
    const { refresh } = useDocs();
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const [opened, setOpened] = useState<null | Opened>(null);
    const workspaceId = workspace?.id ?? '';
    const close = () => setOpened(null);
    const onOpenChange = (open: boolean) => !open && close();

    const value = useMemo<IDocsActions>(
        () => ({
            create: (what, parent) =>
                setOpened({ kind: 'create', parent, what }),
            importPage: (parent) => setOpened({ kind: 'import', parent }),
            manageLabels: () => void navigate('/docs/labels'),
            run: (item, action) => {
                if (action !== 'copy-link') {
                    setOpened({ action, item, kind: 'item' });
                    return;
                }
                const url = pageURL(itemPath(item));
                navigator.clipboard.writeText(url).then(
                    () => toast.success(__('Link copied.')),
                    () => toast.error(__('The link could not be copied.')),
                );
            },
        }),
        [__, navigate, pageURL],
    );

    const item = opened?.kind === 'item' ? opened.item : null;
    const action = opened?.kind === 'item' ? opened.action : null;
    const isPage = item?.kind === 'document';

    const trash = async () => {
        if (!item) return;
        close();
        try {
            if (item.kind === 'document') {
                await api.documentsDocumentIdDelete(workspaceId, item.id);
            } else {
                await api.documentsFoldersFolderIdDelete(workspaceId, item.id);
            }
            refresh();
            if (pathname === itemPath(item)) {
                const state: ITrashedState = {
                    trashed: { id: item.id, kind: item.kind, name: item.name },
                };
                navigate(item.parent ? folderPath(item.parent) : '/docs', {
                    state,
                });
            } else {
                toast.success(__('%s moved to the trash.', item.name));
            }
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/workspace/docs/actions:trash',
            ).debug('failed to trash', {
                id: item.id,
                kind: item.kind,
                ...describeError(err),
            });
            toast.error(__('%s could not be moved to the trash.', item.name));
            refresh();
        }
    };

    return (
        <DocsActionsContext.Provider value={value}>
            {children}

            {opened?.kind === 'create' && (
                <NewItemDialog
                    kind={opened.what}
                    open
                    parent={opened.parent}
                    onCreated={refresh}
                    onOpenChange={onOpenChange}
                />
            )}
            {(opened?.kind === 'import' || (action === 'import' && item)) && (
                <ImportDialog
                    parent={
                        opened?.kind === 'import'
                            ? opened.parent
                            : (item?.id ?? null)
                    }
                    onCreated={refresh}
                    onOpenChange={onOpenChange}
                />
            )}
            {(action === 'new-document' || action === 'new-folder') && item && (
                <NewItemDialog
                    kind={action === 'new-folder' ? 'folder' : 'document'}
                    open
                    parent={item.id}
                    onCreated={refresh}
                    onOpenChange={onOpenChange}
                />
            )}
            {action === 'rename' && item && (
                <NameDialog
                    conflict={
                        isPage
                            ? undefined
                            : __('A folder with this name is already there.')
                    }
                    failure={
                        isPage
                            ? __('The page could not be renamed.')
                            : __('The folder could not be renamed.')
                    }
                    initialName={item.name}
                    open
                    submitLabel={__('Rename')}
                    title={isPage ? __('Rename page') : __('Rename folder')}
                    onOpenChange={onOpenChange}
                    onSave={async (name) => {
                        if (isPage) {
                            await api.documentsDocumentIdPatch(
                                workspaceId,
                                item.id,
                                { name },
                            );
                        } else {
                            await api.documentsFoldersFolderIdPatch(
                                workspaceId,
                                item.id,
                                { name },
                            );
                        }
                        refresh();
                    }}
                />
            )}
            {action === 'export' && item && (
                <ExportDialog
                    documentId={item.id}
                    name={item.name}
                    onOpenChange={onOpenChange}
                />
            )}
            {action === 'access' && item && (
                <AccessDialog item={item} onClose={close} />
            )}
            {action === 'move' && item && (
                <FolderPickerDialog
                    allowRoot
                    conflict={
                        isPage
                            ? undefined
                            : __('A folder with this name is already there.')
                    }
                    description={
                        isPage
                            ? __(
                                  "Its new home: it takes that folder's access, unless restricted.",
                              )
                            : __(
                                  "Where it goes, with everything in it. It takes that folder's access, unless restricted.",
                              )
                    }
                    disabled={new Set(item.parent ? [item.parent] : [])}
                    exclude={isPage ? undefined : item.id}
                    failure={
                        isPage
                            ? __('The page could not be moved.')
                            : __('The folder could not be moved.')
                    }
                    open
                    submitLabel={__('Move')}
                    title={__('Move %s', item.name)}
                    onOpenChange={onOpenChange}
                    onPick={async (target) => {
                        if (isPage) {
                            await api.documentsDocumentIdMovePost(
                                workspaceId,
                                item.id,
                                { folder: target },
                            );
                        } else {
                            await api.documentsFoldersFolderIdMovePost(
                                workspaceId,
                                item.id,
                                { parent: target },
                            );
                        }
                        refresh();
                    }}
                />
            )}
            {action === 'trash' && item && (
                <TrashDialog
                    kind={item.kind}
                    name={item.name}
                    open
                    onConfirm={() => void trash()}
                    onOpenChange={onOpenChange}
                />
            )}
        </DocsActionsContext.Provider>
    );
}
