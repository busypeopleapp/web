import { useMemo, useState } from 'react';
import { Link } from 'react-router';

import { FolderTable } from '@busypeople/app/pages/workspace/docs/folder-table';
import { NewItemDialog } from '@busypeople/app/pages/workspace/docs/parts';
import { folderPath } from '@busypeople/app/pages/workspace/docs/use-docs';
import { useProjectFolder } from '@busypeople/app/pages/workspace/projects/use-project-folder';
import { hasAccess } from '@busypeople/lib/documents/access';
import { Button } from '@busypeople/ui/components/button';
import {
    Card,
    CardAction,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { FilePlus, FolderOpen } from 'lucide-react';

/** How many of its folder's items, and of its linked pages, are listed. */
const SHOWN = 5;

/** The tables show everything: no filters. */
const NO_FILTERS = { labels: null, reviewer: null, status: null };

/** How many linked pages are read, to show the latest updated. */
const LINKED_RANGE = 'items=0-49';

/**
 * A project's documents on its overview: the first items of its folder, the
 * pages linked to it from elsewhere (latest updated first), a new page
 * (for those who can edit the folder, not once archived nor in a
 * read-only workspace), and the folder
 * itself in Documents.
 */
export function ProjectDocumentsCard({ projectId }: { projectId: string }) {
    const { __, __n } = useI18N();
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id ?? '';
    const [round, setRound] = useState(0);
    const [creating, setCreating] = useState(false);
    const { readOnly } = useWorkspaceState();

    const folder = useProjectFolder(projectId, round);
    const folderId = folder.data?.id ?? null;
    const contents = useAPIQuery(
        () =>
            folderId
                ? api.documentsTreeGet(workspaceId, folderId)
                : Promise.resolve({ data: null }),
        [api, folderId, workspaceId, /* effect dep */ round],
        '@busypeople/app/pages/workspace/projects/documents-card:contents',
    );
    const linked = useAPIQuery(
        () =>
            projectId && workspaceId
                ? api.documentsGet(workspaceId, LINKED_RANGE, projectId)
                : Promise.resolve({ data: null }),
        [api, projectId, workspaceId, /* effect dep */ round],
        '@busypeople/app/pages/workspace/projects/documents-card:linked',
    );

    // Pages linked from elsewhere (not its own), latest updated first.
    const linkedPages = useMemo(() => {
        const own = new Set(contents.data?.documents.map((d) => d.id) ?? []);
        return (linked.data?.list ?? [])
            .filter((d) => d.profile === 'page' && !own.has(d.id))
            .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
    }, [contents.data, linked.data]);

    const current = folder.data;
    // No folder to show (none, or not readable): no card.
    if (!folder.loading && !current) return null;

    const canEdit =
        !readOnly &&
        !!current &&
        !current.read_only &&
        hasAccess(current.access, 'edit');
    const items = contents.data
        ? contents.data.folders.length + contents.data.documents.length
        : 0;
    // Its folders first, then its pages, as in Documents.
    const shownFolders = contents.data?.folders.slice(0, SHOWN) ?? [];
    const shownContents = contents.data && {
        ...contents.data,
        documents: contents.data.documents.slice(
            0,
            SHOWN - shownFolders.length,
        ),
        folders: shownFolders,
    };

    return (
        <Card data-slot="project-documents">
            <CardHeader>
                <CardTitle>{__('Documents')}</CardTitle>
                <CardDescription>
                    {__('Its folder and the pages linked to it.')}
                </CardDescription>
                {current && (
                    // On a narrow card, its buttons go under the description.
                    <CardAction
                        className={cn(
                            '@max-md/card-header:col-start-1',
                            '@max-md/card-header:justify-self-start',
                            '@max-md/card-header:row-span-1',
                            '@max-md/card-header:row-start-3',
                            'flex',
                            'flex-wrap',
                            'gap-2',
                        )}
                    >
                        {canEdit && (
                            <Button size="sm" onClick={() => setCreating(true)}>
                                <FilePlus aria-hidden />
                                {__('New page')}
                            </Button>
                        )}
                        <Button asChild size="sm" variant="outline">
                            <Link to={folderPath(current.id)}>
                                <FolderOpen aria-hidden />
                                {__('Open the folder')}
                            </Link>
                        </Button>
                    </CardAction>
                )}
            </CardHeader>
            <CardContent className={cn('flex', 'flex-col', 'gap-4')}>
                {shownContents ? (
                    <div className={cn('flex', 'flex-col', 'gap-1.5')}>
                        <FolderTable
                            actions={false}
                            filters={NO_FILTERS}
                            folders={shownContents.folders}
                            localFilters={false}
                            pages={shownContents.documents}
                            version={round}
                        />
                        {items > SHOWN && current && (
                            <Link
                                className={cn(
                                    'hover:underline',
                                    'self-end',
                                    'text-muted-foreground',
                                    'text-xs',
                                )}
                                to={folderPath(current.id)}
                            >
                                {__n(
                                    'and %d more in the folder',
                                    'and %d more in the folder',
                                    items - SHOWN,
                                    items - SHOWN,
                                )}
                            </Link>
                        )}
                    </div>
                ) : (
                    <Skeleton className={cn('h-24', 'w-full')} />
                )}

                {linkedPages.length > 0 && (
                    <section
                        className={cn('flex', 'flex-col', 'gap-2')}
                        data-slot="project-linked-documents"
                    >
                        <h3 className={cn('font-medium', 'text-sm')}>
                            {__('Linked pages')}
                        </h3>
                        <FolderTable
                            actions={false}
                            filters={NO_FILTERS}
                            folders={[]}
                            localFilters={false}
                            pages={linkedPages.slice(0, SHOWN)}
                            version={round}
                        />
                        {linkedPages.length > SHOWN && (
                            <p
                                className={cn(
                                    'self-end',
                                    'text-muted-foreground',
                                    'text-xs',
                                )}
                            >
                                {__n(
                                    'and %d more linked',
                                    'and %d more linked',
                                    linkedPages.length - SHOWN,
                                    linkedPages.length - SHOWN,
                                )}
                            </p>
                        )}
                    </section>
                )}
            </CardContent>
            {current && (
                <NewItemDialog
                    kind="document"
                    open={creating}
                    parent={current.id}
                    onCreated={() => setRound((r) => r + 1)}
                    onOpenChange={setCreating}
                />
            )}
        </Card>
    );
}
