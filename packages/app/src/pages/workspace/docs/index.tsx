import { useDocsActions } from '@busypeople/app/pages/workspace/docs/actions-context';
import { FolderTable } from '@busypeople/app/pages/workspace/docs/folder-table';
import { DocsHeader } from '@busypeople/app/pages/workspace/docs/header';
import { TrashedNotice } from '@busypeople/app/pages/workspace/docs/parts';
import { DocumentFilterBar } from '@busypeople/app/pages/workspace/docs/properties/filters';
import { useDocumentFilters } from '@busypeople/app/pages/workspace/docs/properties/use-filters';
import { useDocumentLabels } from '@busypeople/app/pages/workspace/docs/properties/use-labels';
import { RecentPages } from '@busypeople/app/pages/workspace/docs/recent';
import {
    changeCount,
    itemChange,
    levelChange,
    useDocs,
} from '@busypeople/app/pages/workspace/docs/use-docs';
import { Button } from '@busypeople/ui/components/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@busypeople/ui/components/dropdown-menu';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useDashboardPage from '@busypeople/ui/hooks/dashboard/use-page';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { Ellipsis, FileUp, FolderPlus, Plus, Tags } from 'lucide-react';

/** How many matching pages are listed, filtered across the workspace. */
const RESULTS_RANGE = 'items=0-99';

/**
 * The documents at the root, as a table (anyone creates pages and folders
 * here). Filtered, the matching pages of the whole workspace instead.
 */
const DocsRoot = () => {
    const { __, __p } = useI18N();
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const { changes, round } = useDocs();
    const { create, importPage, manageLabels } = useDocsActions();
    const { documents: settings } = useWorkspaceSettings();
    const { readOnly } = useWorkspaceState();
    const filters = useDocumentFilters();
    const { categories: labelCategories } = useDocumentLabels();
    const workspaceId = workspace?.id ?? '';
    const { filters: f } = filters;

    const root = useAPIQuery(
        () => api.documentsTreeGet(workspaceId, null),
        [
            api,
            workspaceId,
            /* effect dep */ round,
            /* effect dep */ changeCount(changes, [levelChange(null)]),
        ],
        '@busypeople/app/pages/workspace/docs/index:root',
    );
    const matching = useAPIQuery(
        () =>
            filters.active
                ? api.documentsGet(
                      workspaceId,
                      RESULTS_RANGE,
                      undefined,
                      undefined,
                      undefined,
                      f.status ?? undefined,
                      f.labels ?? undefined,
                      undefined,
                      undefined,
                      f.reviewer,
                  )
                : Promise.resolve({ data: null }),
        [
            api,
            f.reviewer,
            f.labels,
            f.status,
            filters.active,
            workspaceId,
            /* effect dep */ round,
        ],
        '@busypeople/app/pages/workspace/docs/index:matching',
    );

    useDashboardPage({ bare: true, title: __('Documents') });

    const pages = filters.active
        ? (matching.data?.list ?? []).filter((d) => d.profile === 'page')
        : (root.data?.documents ?? []);
    const data = filters.active ? matching.data : root.data;
    const error = filters.active ? matching.error : root.error;

    return (
        <div className={cn('flex', 'flex-1', 'flex-col')} data-slot="docs-root">
            <DocsHeader breadcrumb={[]}>
                {/* A read-only workspace: nothing added. */}
                {!readOnly && (
                    <Button size="sm" onClick={() => create('document', null)}>
                        <Plus />
                        {__('New page')}
                    </Button>
                )}
                {!readOnly && (
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button
                                aria-label={__('More actions')}
                                size="icon-sm"
                                title={__('More actions')}
                                variant="ghost"
                            >
                                <Ellipsis />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            <DropdownMenuItem
                                onSelect={() => create('folder', null)}
                            >
                                <FolderPlus />
                                {__('New folder')}
                            </DropdownMenuItem>
                            {settings.imports && (
                                <DropdownMenuItem
                                    onSelect={() => importPage(null)}
                                >
                                    <FileUp />
                                    {__('Import a page…')}
                                </DropdownMenuItem>
                            )}
                            <DropdownMenuItem onSelect={manageLabels}>
                                <Tags />
                                {__p('document-labels', 'Manage labels')}
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                )}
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
                {!filters.active && <RecentPages />}
                <h1 className={cn('font-bold', 'text-3xl', 'tracking-tight')}>
                    {__('All documents')}
                </h1>
                <DocumentFilterBar
                    categories={labelCategories ?? []}
                    filters={filters}
                />
                {filters.active && (
                    <p className={cn('text-muted-foreground', 'text-sm')}>
                        {__('Matching pages across the workspace.')}
                    </p>
                )}
                {data ? (
                    <FolderTable
                        filters={f}
                        folders={
                            filters.active ? [] : (root.data?.folders ?? [])
                        }
                        localFilters={false}
                        pages={pages}
                        version={
                            round +
                            changeCount(
                                changes,
                                pages.map((d) => itemChange(d.id)),
                            )
                        }
                    />
                ) : error ? (
                    <p className={cn('text-destructive', 'text-sm')}>
                        {__('The documents could not be loaded.')}
                    </p>
                ) : (
                    <Skeleton className={cn('h-24', 'w-full')} />
                )}
            </section>
        </div>
    );
};

export default DocsRoot;
