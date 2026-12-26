import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router';

import { useDocsActions } from '@busypeople/app/pages/workspace/docs/actions-context';
import { FolderTable } from '@busypeople/app/pages/workspace/docs/folder-table';
import {
    DocsHeader,
    type IDocsCrumb,
} from '@busypeople/app/pages/workspace/docs/header';
import { DocsItemMenu } from '@busypeople/app/pages/workspace/docs/item-menu';
import {
    folderIcon,
    folderItem,
} from '@busypeople/app/pages/workspace/docs/items';
import {
    NotFound,
    TrashedNotice,
} from '@busypeople/app/pages/workspace/docs/parts';
import { DocumentFilterBar } from '@busypeople/app/pages/workspace/docs/properties/filters';
import { useDocumentFilters } from '@busypeople/app/pages/workspace/docs/properties/use-filters';
import { useDocumentLabels } from '@busypeople/app/pages/workspace/docs/properties/use-labels';
import {
    changeCount,
    folderPath,
    itemChange,
    levelChange,
    useDocs,
    useFolderName,
} from '@busypeople/app/pages/workspace/docs/use-docs';
import {
    hasAccess,
    holdsSystemFolders,
} from '@busypeople/lib/documents/access';
import { isNotFoundError } from '@busypeople/lib/error/service.error';
import { Button } from '@busypeople/ui/components/button';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useDashboardPage from '@busypeople/ui/hooks/dashboard/use-page';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { Plus } from 'lucide-react';

/**
 * A folder, edge to edge: a slim header stuck to the top (its folders, its
 * access, a new page, its actions), then what it holds as a table, with
 * its pages' properties, filtered by status, labels or reviewer.
 */
const DocsFolder = () => {
    const { __ } = useI18N();
    const { folderId = '' } = useParams();
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const { changes, reveal, round } = useDocs();
    const { create, run } = useDocsActions();
    const filters = useDocumentFilters();
    const { categories: labelCategories } = useDocumentLabels();
    // Its ancestors' ids, once read: renamed or moved, the path reads again.
    const [pathIds, setPathIds] = useState<string[]>([]);
    const folderName = useFolderName();
    const workspaceId = workspace?.id ?? '';
    const deps = [
        api,
        folderId,
        workspaceId,
        /* effect dep */ round,
        /* effect dep */ changeCount(changes, [
            itemChange(folderId),
            levelChange(folderId),
            ...pathIds.map(itemChange),
        ]),
    ];

    const folder = useAPIQuery(
        () => api.documentsFoldersFolderIdGet(workspaceId, folderId),
        deps,
        '@busypeople/app/pages/workspace/docs/folder:folder',
    );
    const path = useAPIQuery(
        () => api.documentsFoldersFolderIdPathGet(workspaceId, folderId),
        deps,
        '@busypeople/app/pages/workspace/docs/folder:path',
    );
    const contents = useAPIQuery(
        () => api.documentsTreeGet(workspaceId, folderId),
        deps,
        '@busypeople/app/pages/workspace/docs/folder:contents',
    );

    const current = folder.data;
    // Its ancestors the user can see (a path may start below the root).
    const ancestors = useMemo(
        () => (path.data?.list ?? []).filter((f) => f.id !== folderId),
        [folderId, path.data],
    );
    useEffect(() => {
        setPathIds(ancestors.map((f) => f.id));
    }, [ancestors]);

    // Opened in the tree, down to it.
    useEffect(() => {
        if (current) reveal([...ancestors.map((f) => f.id), current.id]);
    }, [ancestors, current, reveal]);

    const name = current ? folderName(current) : '';
    const { readOnly } = useWorkspaceState();
    const canEdit =
        !readOnly &&
        !!current &&
        !current.read_only &&
        !holdsSystemFolders(current) &&
        hasAccess(current.access, 'edit');

    // The page draws its own header; the title names the window.
    useDashboardPage({ bare: true, title: name });

    if (folder.error) {
        return (
            <div className={cn('p-4')}>
                {isNotFoundError(folder.error) ? (
                    <NotFound kind="folder" />
                ) : (
                    <p className={cn('text-destructive', 'text-sm')}>
                        {__('The folder could not be loaded.')}
                    </p>
                )}
            </div>
        );
    }
    if (!current) {
        return (
            <div className={cn('p-4')}>
                <Skeleton className={cn('h-24', 'w-full')} />
            </div>
        );
    }

    const item = folderItem(current, name);
    const breadcrumb: IDocsCrumb[] = [
        // Folders the user can't see are left out: a gap before.
        ...(path.data?.list[0]?.parent ? [{ label: '…' }] : []),
        ...ancestors.map((f) => ({
            href: folderPath(f.id),
            icon: folderIcon(f),
            label: folderName(f),
        })),
        { icon: folderIcon(current), label: name },
    ];

    return (
        <div
            className={cn('flex', 'flex-1', 'flex-col')}
            data-slot="docs-folder"
        >
            <DocsHeader breadcrumb={breadcrumb}>
                <Button
                    size="sm"
                    variant="outline"
                    onClick={() => run(item, 'access')}
                >
                    {__('Share')}
                </Button>
                {canEdit && (
                    <Button
                        size="sm"
                        onClick={() => create('document', current.id)}
                    >
                        <Plus />
                        {__('New page')}
                    </Button>
                )}
                <DocsItemMenu
                    align="end"
                    className={cn('size-8')}
                    item={item}
                />
            </DocsHeader>

            <section
                className={cn(
                    'flex',
                    'flex-col',
                    'gap-4',
                    'md:px-10',
                    'px-4',
                    'py-8',
                )}
            >
                <TrashedNotice />
                <h1 className={cn('font-bold', 'text-3xl', 'tracking-tight')}>
                    {name}
                </h1>
                {current.read_only && (
                    <p className={cn('text-muted-foreground', 'text-sm')}>
                        {__(
                            "This project is archived: its folder can't change.",
                        )}
                    </p>
                )}
                <DocumentFilterBar
                    categories={labelCategories ?? []}
                    filters={filters}
                />
                {contents.data ? (
                    <FolderTable
                        filters={filters.filters}
                        folders={contents.data.folders}
                        localFilters
                        pages={contents.data.documents}
                        version={
                            round +
                            changeCount(
                                changes,
                                contents.data.documents.map((d) =>
                                    itemChange(d.id),
                                ),
                            )
                        }
                    />
                ) : (
                    <Skeleton className={cn('h-24', 'w-full')} />
                )}
            </section>
        </div>
    );
};

export default DocsFolder;
