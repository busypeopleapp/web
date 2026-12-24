import { useState } from 'react';

import { DocsHeader } from '@busypeople/app/pages/workspace/docs/header';
import {
    useDocs,
    useFolderName,
} from '@busypeople/app/pages/workspace/docs/use-docs';
import {
    daysBeforePurge,
    purgeBatches,
    trashDescendants,
    trashTree,
} from '@busypeople/lib/documents/trash';
import { describeError } from '@busypeople/lib/error/describe';
import {
    isConflictError,
    isNotFoundError,
} from '@busypeople/lib/error/service.error';
import type { DocumentsPurgeTrashInput } from '@busypeople/server/client/api';
import { Button } from '@busypeople/ui/components/button';
import { Checkbox } from '@busypeople/ui/components/checkbox';
import { RelativeTime } from '@busypeople/ui/components/relative-time';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useDashboardPage from '@busypeople/ui/hooks/dashboard/use-page';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { FileText, Folder, RotateCcw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

/** A trashed page or folder, as listed. */
interface ITrashed {
    id: string;
    kind: 'document' | 'folder';
    name: string;
    /** Its folder (a page's home, a folder's parent). */
    parent: null | string;
    trashedAt: string;
}

/** A trashed item's key: its kind and id. */
const keyOf = (item: Pick<ITrashed, 'id' | 'kind'>) =>
    `${item.kind}:${item.id}`;

/**
 * The trash: pages and folders trashed themselves that the user manages,
 * each restored or deleted for good (a folder with its subfolders and
 * their pages), several at once, or all; all deleted for good after the
 * workspace's retention, said for each.
 */
const DocsTrash = () => {
    const { __, __n } = useI18N();
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const { documents: settings } = useWorkspaceSettings();
    // A read-only workspace: the trash listed, nothing restored or deleted.
    const { readOnly } = useWorkspaceState();
    const { getLogger } = useLogger();
    const { refresh, round } = useDocs();
    const folderName = useFolderName();
    const workspaceId = workspace?.id ?? '';
    const [busy, setBusy] = useState(false);
    const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
    // Deleted or restored here: off the list until it's read again.
    const [gone, setGone] = useState<ReadonlySet<string>>(new Set());
    const trash = useAPIQuery(
        () => api.documentsTrashGet(workspaceId),
        [api, round, workspaceId],
        '@busypeople/app/pages/workspace/docs/trash',
    );

    useDashboardPage({ bare: true, title: __('Trash') });

    const items: ITrashed[] = [
        ...(trash.data?.folders ?? []).map((f) => ({
            id: f.id,
            kind: 'folder' as const,
            name: folderName(f),
            parent: f.parent,
            trashedAt: f.trashed_at ?? '',
        })),
        ...(trash.data?.documents ?? []).map((d) => ({
            id: d.id,
            kind: 'document' as const,
            name: d.name || __('Untitled'),
            parent: d.folder,
            trashedAt: d.trashed_at ?? '',
        })),
    ]
        .filter((item) => !gone.has(keyOf(item)))
        .sort((a, b) => Date.parse(b.trashedAt) - Date.parse(a.trashedAt));
    // What a trashed folder held, under it (it goes with it).
    const places = trashTree(items);
    const byId = new Map(
        places
            .filter((p) => p.entry.kind === 'folder')
            .map((p) => [p.entry.id, p] as const),
    );
    const picked = items.filter((item) => selected.has(keyOf(item)));
    /** Whether a folder above it is picked (it goes with that one). */
    const pickedAbove = (under: null | string): boolean => {
        for (let at = under; at; at = byId.get(at)?.under ?? null) {
            if (selected.has(keyOf({ id: at, kind: 'folder' }))) return true;
        }
        return false;
    };
    // Sent: the picked ones not already going with a picked folder.
    const toPurge = places
        .filter((p) => selected.has(keyOf(p.entry)) && !pickedAbove(p.under))
        .map((p) => p.entry);
    const allPicked = items.length > 0 && picked.length === items.length;

    const logger = getLogger('@busypeople/app/pages/workspace/docs/trash');

    /** Deletes for good: some items, or all of the trash (`all`). */
    const purge = async (what: ITrashed[] | 'all') => {
        setBusy(true);
        const deleted = new Set<string>();
        let skipped = 0;
        const call = async (input: DocumentsPurgeTrashInput) => {
            const res = await api.documentsTrashPurgePost(workspaceId, input);
            for (const id of res.data.documents) {
                deleted.add(keyOf({ id, kind: 'document' }));
            }
            for (const id of res.data.folders) {
                deleted.add(keyOf({ id, kind: 'folder' }));
            }
            skipped += res.data.skipped.length;
            return res.data.more;
        };
        try {
            if (what === 'all') {
                // Up to the server's limit per call: again while more.
                while (await call({ all: true })) {
                    // Next batch.
                }
            } else {
                const ids = (kind: ITrashed['kind']) =>
                    what.filter((i) => i.kind === kind).map((i) => i.id);
                for (const batch of purgeBatches(
                    ids('document'),
                    ids('folder'),
                )) {
                    await call(batch);
                }
            }
        } catch (err) {
            logger.debug('failed to delete for good', describeError(err));
            toast.error(__('The trash could not be emptied.'));
        } finally {
            setGone((was) => new Set([...was, ...deleted]));
            setSelected(new Set());
            setBusy(false);
            if (deleted.size) {
                toast.success(
                    __n(
                        '%d item deleted for good.',
                        '%d items deleted for good.',
                        deleted.size,
                        deleted.size,
                    ),
                );
                refresh();
            }
            if (skipped) {
                toast.warning(
                    __n(
                        '%d item was not deleted: already gone or not yours to manage.',
                        '%d items were not deleted: already gone or not yours to manage.',
                        skipped,
                        skipped,
                    ),
                );
            }
        }
    };

    const restore = async (item: ITrashed) => {
        setBusy(true);
        try {
            if (item.kind === 'folder') {
                await api.documentsFoldersFolderIdRestorePost(
                    workspaceId,
                    item.id,
                );
            } else {
                await api.documentsDocumentIdRestorePost(workspaceId, item.id);
            }
            setGone((was) => new Set(was).add(keyOf(item)));
            toast.success(__('“%s” restored.', item.name));
            refresh();
        } catch (err) {
            logger.debug('failed to restore', describeError(err));
            toast.error(
                isNotFoundError(err) || isConflictError(err)
                    ? __('It is no longer in the trash.')
                    : __('It could not be restored.'),
            );
        } finally {
            setBusy(false);
        }
    };

    /** The confirmation of deleting these for good. */
    const confirmFor = (what: ITrashed[]) => ({
        message: what.some((i) => i.kind === 'folder')
            ? __(
                  'A folder goes with its subfolders and the pages in them. This can’t be undone.',
              )
            : __('This can’t be undone.'),
        title: __n(
            'Delete %d item permanently?',
            'Delete %d items permanently?',
            what.length,
            what.length,
        ),
    });

    // A folder with what's under it; a child unpicked unpicks the folders
    // above it (they'd take it along).
    const toggle = (item: ITrashed, on: boolean) =>
        setSelected((was) => {
            const next = new Set(was);
            const below =
                item.kind === 'folder' ? trashDescendants(places, item.id) : [];
            for (const entry of [item, ...below]) {
                if (on) next.add(keyOf(entry));
                else next.delete(keyOf(entry));
            }
            if (!on) {
                const place = places.find(
                    (p) => keyOf(p.entry) === keyOf(item),
                );
                for (
                    let at = place?.under ?? null;
                    at;
                    at = byId.get(at)?.under ?? null
                ) {
                    next.delete(keyOf({ id: at, kind: 'folder' }));
                }
            }
            return next;
        });

    return (
        <div
            className={cn('flex', 'flex-1', 'flex-col')}
            data-slot="docs-trash"
        >
            <DocsHeader breadcrumb={[{ label: __('Trash') }]}>
                {items.length > 0 && !readOnly && (
                    <Button
                        confirmOnClick={{
                            message: __(
                                'Everything listed here is deleted permanently, folders with their subfolders and pages. This can’t be undone.',
                            ),
                            title: __('Empty the trash?'),
                        }}
                        disabled={busy}
                        size="sm"
                        variant="outline"
                        onClick={() => void purge('all')}
                    >
                        <Trash2 />
                        {__('Empty the trash')}
                    </Button>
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
                <h1 className={cn('font-bold', 'text-3xl', 'tracking-tight')}>
                    {__('Trash')}
                </h1>
                <p className={cn('text-muted-foreground', 'text-sm')}>
                    {__n(
                        'What you trashed and manage stays here %d day, then is deleted for good.',
                        'What you trashed and manage stays here %d days, then is deleted for good.',
                        settings.trashRetentionDays,
                        settings.trashRetentionDays,
                    )}
                </p>
                {trash.loading && !trash.data ? (
                    <Skeleton className={cn('h-24', 'w-full')} />
                ) : trash.error ? (
                    <p className={cn('text-destructive', 'text-sm')}>
                        {__('The trash could not be loaded.')}
                    </p>
                ) : items.length === 0 ? (
                    <p
                        className={cn(
                            'py-6',
                            'text-muted-foreground',
                            'text-sm',
                        )}
                    >
                        {__('The trash is empty.')}
                    </p>
                ) : (
                    <div className={cn('border', 'rounded-lg')}>
                        <div
                            className={cn(
                                'bg-muted/30',
                                'border-b',
                                'flex',
                                'gap-3',
                                'items-center',
                                'min-h-11',
                                'px-4',
                                'py-2',
                            )}
                        >
                            {!readOnly && (
                                <Checkbox
                                    aria-label={__('Select all')}
                                    checked={
                                        allPicked
                                            ? true
                                            : picked.length
                                              ? 'indeterminate'
                                              : false
                                    }
                                    onCheckedChange={(on) =>
                                        setSelected(
                                            on === true
                                                ? new Set(items.map(keyOf))
                                                : new Set(),
                                        )
                                    }
                                />
                            )}
                            <span
                                className={cn(
                                    'flex-1',
                                    'text-muted-foreground',
                                    'text-sm',
                                )}
                            >
                                {picked.length
                                    ? __n(
                                          '%d selected',
                                          '%d selected',
                                          picked.length,
                                          picked.length,
                                      )
                                    : __n(
                                          '%d item',
                                          '%d items',
                                          items.length,
                                          items.length,
                                      )}
                            </span>
                            {picked.length > 0 && (
                                <Button
                                    confirmOnClick={confirmFor(picked)}
                                    disabled={busy}
                                    size="sm"
                                    variant="destructive"
                                    onClick={() => void purge(toPurge)}
                                >
                                    <Trash2 />
                                    {__(
                                        'Delete permanently (%d)',
                                        picked.length,
                                    )}
                                </Button>
                            )}
                        </div>
                        <ul className={cn('divide-y')}>
                            {places.map(({ depth, entry: item, under }) => {
                                const holder = under
                                    ? byId.get(under)?.entry.name
                                    : null;
                                const left = daysBeforePurge(
                                    item.trashedAt,
                                    settings.trashRetentionDays,
                                );
                                const Icon =
                                    item.kind === 'folder' ? Folder : FileText;
                                return (
                                    <li
                                        className={cn(
                                            'flex',
                                            'flex-wrap',
                                            'gap-3',
                                            'items-center',
                                            'px-4',
                                            'py-3',
                                        )}
                                        data-kind={item.kind}
                                        data-slot="docs-trash-item"
                                        key={keyOf(item)}
                                        // Under its trashed folder.
                                        style={{
                                            paddingLeft: `${1 + depth * 1.75}rem`,
                                        }}
                                    >
                                        {!readOnly && (
                                            <Checkbox
                                                aria-label={__(
                                                    'Select %s',
                                                    item.name,
                                                )}
                                                checked={selected.has(
                                                    keyOf(item),
                                                )}
                                                onCheckedChange={(on) =>
                                                    toggle(item, on === true)
                                                }
                                            />
                                        )}
                                        <Icon
                                            aria-hidden
                                            className={cn(
                                                'shrink-0',
                                                'size-4',
                                                'text-muted-foreground',
                                            )}
                                        />
                                        <div
                                            className={cn(
                                                'flex',
                                                'flex-1',
                                                'flex-col',
                                                'min-w-0',
                                            )}
                                        >
                                            <span
                                                className={cn(
                                                    'font-medium',
                                                    'text-sm',
                                                    'truncate',
                                                )}
                                            >
                                                {item.name}
                                            </span>
                                            <span
                                                className={cn(
                                                    'text-muted-foreground',
                                                    'text-xs',
                                                )}
                                            >
                                                {holder &&
                                                    `${__('In “%s”', holder)} · `}
                                                <RelativeTime
                                                    at={item.trashedAt}
                                                    sentence={(ago) =>
                                                        __('Trashed %s', ago)
                                                    }
                                                />
                                                {left !== null &&
                                                    ` · ${
                                                        left === 0
                                                            ? __(
                                                                  'deleted for good soon',
                                                              )
                                                            : __n(
                                                                  'deleted for good in %d day',
                                                                  'deleted for good in %d days',
                                                                  left,
                                                                  left,
                                                              )
                                                    }`}
                                            </span>
                                        </div>
                                        {!readOnly && (
                                            <div
                                                className={cn('flex', 'gap-2')}
                                            >
                                                <Button
                                                    disabled={busy}
                                                    size="sm"
                                                    variant="outline"
                                                    onClick={() =>
                                                        void restore(item)
                                                    }
                                                >
                                                    <RotateCcw />
                                                    {__('Restore')}
                                                </Button>
                                                <Button
                                                    confirmOnClick={confirmFor([
                                                        item,
                                                    ])}
                                                    disabled={busy}
                                                    size="sm"
                                                    variant="ghost"
                                                    onClick={() =>
                                                        void purge([item])
                                                    }
                                                >
                                                    <Trash2 />
                                                    {__('Delete for good')}
                                                </Button>
                                            </div>
                                        )}
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                )}
            </section>
        </div>
    );
};

export default DocsTrash;
