import {
    createContext,
    createElement,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import { Link, useLocation, useNavigate } from 'react-router';

import { useDocsActions } from '@busypeople/app/pages/workspace/docs/actions-context';
import { DocsItemMenu } from '@busypeople/app/pages/workspace/docs/item-menu';
import {
    documentItem,
    folderIcon,
    folderItem,
} from '@busypeople/app/pages/workspace/docs/items';
import {
    changeCount,
    type DocsChanges,
    documentPath,
    folderPath,
    levelChange,
    SHARED_CHANGE,
    useDocs,
    useFolderName,
} from '@busypeople/app/pages/workspace/docs/use-docs';
import { useFavorites } from '@busypeople/app/pages/workspace/docs/use-favorites';
import debounce from '@busypeople/lib/async/debounce';
import {
    hasAccess,
    holdsSystemFolders,
} from '@busypeople/lib/documents/access';
import {
    type DropPosition,
    dropPosition,
    type IDragItem,
    type IDropRow,
    type MoveRequest,
    moveFor,
} from '@busypeople/lib/documents/moves';
import { searchable } from '@busypeople/lib/documents/search';
import { describeError } from '@busypeople/lib/error/describe';
import { isConflictError } from '@busypeople/lib/error/service.error';
import { contentRange } from '@busypeople/lib/http/content-range';
import { readPages } from '@busypeople/lib/http/read-pages';
import type {
    DocumentsTreeOutput,
    DocumentsTreeDocumentOutput,
} from '@busypeople/server/client/api';
import { Button } from '@busypeople/ui/components/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@busypeople/ui/components/dropdown-menu';
import { Input } from '@busypeople/ui/components/input';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import { ViaAppBadges } from '@busypeople/ui/components/via-app-badge';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import {
    ChevronRight,
    FilePlus,
    FileText,
    FileUp,
    FolderPlus,
    LibraryBig,
    Link2,
    Lock,
    Plus,
    Search,
    Star,
    Tags,
    Trash2,
} from 'lucide-react';

/** A folder as the tree lists it. */
type TreeFolderItem = DocumentsTreeOutput['folders'][number];

interface ITreeProps {
    /** Live changes so far: a level reads again on its own. */
    changes: DocsChanges;
    /** The folders shown open. */
    expanded: ReadonlySet<string>;
    onToggle: (folderId: string) => void;
    /** Bumped to read the tree again. */
    round: number;
}

/** Indent per level, in rem. */
const INDENT = 0.75;

/** A row dragged: what moves, and its name for messages. */
interface IDragged extends IDragItem {
    name: string;
}

/** Dragging rows around the tree, shared by its rows. */
interface ITreeDrag {
    dragged: IDragged | null;
    drop: (row: IDropRow, position: DropPosition) => void;
    /** Where the dragged row would land now: a row's key and position. */
    hint: { key: string; position: DropPosition } | null;
    setDragged: (dragged: IDragged | null) => void;
    setHint: (hint: ITreeDrag['hint']) => void;
}

const TreeDragContext = createContext<ITreeDrag | null>(null);

/**
 * The tree of folders and pages the user can see, read one level at a time
 * as folders open: links to each, the one open highlighted. Folders and
 * pages are moved by dragging them: into a folder, or before or after a
 * row; links only reordered in their folder.
 */
export function DocsTree({
    changes,
    expanded,
    onChanged,
    onReveal,
    onToggle,
    round,
}: ITreeProps & {
    /** Something moved: the tree to read again. */
    onChanged: () => void;
    /** Opens these folders. */
    onReveal: (folderIds: string[]) => void;
}) {
    const { __, __p } = useI18N();
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const { pathname } = useLocation();
    const { create, importPage, manageLabels } = useDocsActions();
    const { documents: settings } = useWorkspaceSettings();
    // A read-only workspace: nothing added nor moved.
    const { readOnly } = useWorkspaceState();
    const [dragged, setDragged] = useState<IDragged | null>(null);
    const [hint, setHint] = useState<ITreeDrag['hint']>(null);
    const [error, setError] = useState<null | string>(null);
    const workspaceId = workspace?.id ?? '';

    const run = useCallback(
        async (move: MoveRequest, name: string) => {
            setError(null);
            const place = { after: move.after, before: move.before };
            try {
                if (move.kind === 'document') {
                    await api.documentsDocumentIdMovePost(
                        workspaceId,
                        move.id,
                        {
                            ...place,
                            folder: move.folder,
                        },
                    );
                } else if (move.kind === 'folder') {
                    await api.documentsFoldersFolderIdMovePost(
                        workspaceId,
                        move.id,
                        { ...place, parent: move.parent },
                    );
                } else {
                    await api.documentsDocumentIdFoldersFolderIdMovePost(
                        workspaceId,
                        move.id,
                        move.folder,
                        place,
                    );
                }
                const into =
                    move.kind === 'document'
                        ? move.folder
                        : move.kind === 'folder'
                          ? move.parent
                          : null;
                if (into) onReveal([into]);
                onChanged();
            } catch (err) {
                getLogger(
                    '@busypeople/app/pages/workspace/docs/tree:move',
                ).debug('failed to move', { move, ...describeError(err) });
                setError(
                    isConflictError(err) && move.kind === 'folder'
                        ? __('A folder with this name is already there.')
                        : __('%s could not be moved.', name),
                );
            }
        },
        [__, api, getLogger, onChanged, onReveal, workspaceId],
    );

    const drag = useMemo<ITreeDrag>(
        () => ({
            dragged,
            drop: (row, position) => {
                const move = dragged && moveFor(dragged, row, position);
                setDragged(null);
                setHint(null);
                if (move && dragged) void run(move, dragged.name);
            },
            hint,
            setDragged,
            setHint,
        }),
        [dragged, hint, run],
    );

    return (
        <nav
            aria-label={__('Documents')}
            className={cn('flex', 'flex-col', 'gap-0.5', 'text-sm')}
            data-slot="docs-tree"
        >
            {error && (
                <p
                    className={cn(
                        'px-2',
                        'py-1',
                        'text-destructive',
                        'text-xs',
                    )}
                    role="alert"
                >
                    {error}
                </p>
            )}
            <SearchBox pathname={pathname} />
            <Link
                aria-current={pathname === '/docs' ? 'page' : undefined}
                className={cn(rowClass(pathname === '/docs'), 'pl-2')}
                to="/docs"
            >
                <LibraryBig
                    className={cn(
                        'shrink-0',
                        'size-4',
                        'text-muted-foreground',
                    )}
                />
                {__('All documents')}
            </Link>
            <Favorites pathname={pathname} />
            <div
                className={cn(
                    'flex',
                    'items-center',
                    'justify-between',
                    'pb-1',
                    'pl-2',
                    'pt-4',
                )}
            >
                <h3
                    className={cn(
                        'font-medium',
                        'text-muted-foreground',
                        'text-xs',
                    )}
                >
                    {__('Workspace')}
                </h3>
                {!readOnly && (
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button
                                aria-label={__('New page or folder')}
                                size="icon-xs"
                                title={__('New page or folder')}
                                variant="ghost"
                            >
                                <Plus />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            <DropdownMenuItem
                                onSelect={() => create('document', null)}
                            >
                                <FilePlus />
                                {__('New page')}
                            </DropdownMenuItem>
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
                        </DropdownMenuContent>
                    </DropdownMenu>
                )}
            </div>
            <TreeDragContext.Provider value={readOnly ? null : drag}>
                <TreeLevel
                    canAdd
                    changes={changes}
                    depth={0}
                    expanded={expanded}
                    folder={null}
                    round={round}
                    onToggle={onToggle}
                />
                <SharedWithMe
                    changes={changes}
                    expanded={expanded}
                    round={round}
                    onToggle={onToggle}
                />
            </TreeDragContext.Provider>
            <button
                className={cn(rowClass(false), 'mt-3', 'pl-2', 'text-left')}
                type="button"
                onClick={manageLabels}
            >
                <Tags
                    className={cn(
                        'shrink-0',
                        'size-4',
                        'text-muted-foreground',
                    )}
                />
                {__p('document-labels', 'Manage labels')}
            </button>
            <Link
                aria-current={pathname === '/docs/trash' ? 'page' : undefined}
                className={cn(rowClass(pathname === '/docs/trash'), 'pl-2')}
                to="/docs/trash"
            >
                <Trash2
                    className={cn(
                        'shrink-0',
                        'size-4',
                        'text-muted-foreground',
                    )}
                />
                {__('Trash')}
            </Link>
        </nav>
    );
}

/** Typing pauses this long before the search runs. */
const SEARCH_DEBOUNCE_MS = 250;

/**
 * The pages' search: from 2 letters or digits, the results page opens and
 * follows what's typed (a pause, or Enter at once); Escape empties it.
 * Left empty when the results are left.
 */
function SearchBox({ pathname }: { pathname: string }) {
    const { __ } = useI18N();
    const navigate = useNavigate();
    const { search } = useLocation();
    const onResults = pathname === '/docs/search';
    const box = useRef<HTMLInputElement>(null);
    useEffect(() => {
        if (!onResults && box.current) box.current.value = '';
    }, [onResults]);

    const go = (value: string) => {
        const query = value.trim();
        if (!searchable(query)) return;
        void navigate(`/docs/search?q=${encodeURIComponent(query)}`, {
            // Typing on the results: one history entry, not one per word.
            replace: onResults,
        });
    };

    return (
        <div className={cn('pb-2', 'relative')} role="search">
            <Search
                aria-hidden
                className={cn(
                    '-translate-y-1/2',
                    'absolute',
                    'left-2',
                    'pointer-events-none',
                    'size-4',
                    'text-muted-foreground',
                    'top-[calc(50%-0.25rem)]',
                )}
            />
            <Input
                aria-label={__('Search the pages')}
                className={cn('h-8', 'pl-8')}
                defaultValue={
                    onResults
                        ? (new URLSearchParams(search).get('q') ?? '')
                        : ''
                }
                placeholder={__('Search…')}
                ref={box}
                type="search"
                onChange={(e) => {
                    const value = e.target.value;
                    debounce(
                        'docs-search',
                        () => go(value),
                        SEARCH_DEBOUNCE_MS,
                    );
                }}
                onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        go(e.currentTarget.value);
                    } else if (e.key === 'Escape') {
                        e.currentTarget.value = '';
                    }
                }}
            />
        </div>
    );
}

/** The user's favorite pages, first in the tree; none: nothing shown. */
function Favorites({ pathname }: { pathname: string }) {
    const { __ } = useI18N();
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const { round } = useDocs();
    const folderName = useFolderName();
    const { list } = useFavorites();
    const workspaceId = workspace?.id ?? '';
    const key = list.map((d) => `${d.id}:${d.folder ?? ''}`).join(',');
    // Each favorite's folders, from the top: its path.
    const paths = useAPIQuery(
        async () => ({
            data: new Map(
                await Promise.all(
                    list.map(async (d) => {
                        if (!d.folder) return [d.id, [] as string[]] as const;
                        try {
                            const res = await api.documentsDocumentIdPathGet(
                                workspaceId,
                                d.id,
                            );
                            return [
                                d.id,
                                res.data.list.map(folderName),
                            ] as const;
                        } catch {
                            return [d.id, [] as string[]] as const;
                        }
                    }),
                ),
            ),
        }),

        [api, key, round, workspaceId],
        '@busypeople/app/pages/workspace/docs/tree:favorite-paths',
    );
    if (!list.length) return null;
    return (
        <section
            aria-label={__('Favorites')}
            className={cn('flex', 'flex-col', 'gap-0.5')}
            data-slot="docs-favorites"
        >
            <h3
                className={cn(
                    'font-medium',
                    'pb-1',
                    'pl-2',
                    'pt-4',
                    'text-muted-foreground',
                    'text-xs',
                )}
            >
                {__('Favorites')}
            </h3>
            {list.map((d) => {
                const href = documentPath(d.id);
                const name = d.name || __('Untitled');
                const folders = paths.data?.get(d.id) ?? [];
                return (
                    <Link
                        aria-current={pathname === href ? 'page' : undefined}
                        className={cn(rowClass(pathname === href), 'pl-2')}
                        key={d.id}
                        title={[...folders, name].join(' / ')}
                        to={href}
                    >
                        <Star
                            className={cn(
                                'fill-amber-400',
                                'shrink-0',
                                'size-4',
                                'text-amber-400',
                            )}
                        />
                        <FavoritePath folders={folders} name={name} />
                    </Link>
                );
            })}
        </section>
    );
}

/** A path's separator. */
function Slash() {
    return (
        <span
            aria-hidden
            className={cn('px-0.5', 'shrink-0', 'text-muted-foreground')}
        >
            /
        </span>
    );
}

/**
 * A favorite's path: its first folder, "…" for the ones between, its last
 * folder, and its name. Short of room, the last folder gives way first,
 * then the first one, the name last.
 */
function FavoritePath({ folders, name }: { folders: string[]; name: string }) {
    const first = folders[0];
    const last = folders.length > 1 ? folders.at(-1) : undefined;
    const skipped = folders.length > 2;
    const muted = cn('min-w-0', 'text-muted-foreground', 'truncate');
    return (
        <span className={cn('flex', 'items-baseline', 'min-w-0')}>
            {first && (
                <>
                    <span className={muted} style={{ flexShrink: 1 }}>
                        {first}
                    </span>
                    <Slash />
                </>
            )}
            {skipped && (
                <>
                    <span className={cn('shrink-0', 'text-muted-foreground')}>
                        …
                    </span>
                    <Slash />
                </>
            )}
            {last && (
                <>
                    <span className={muted} style={{ flexShrink: 100 }}>
                        {last}
                    </span>
                    <Slash />
                </>
            )}
            {/* Whole, unless it's longer than the row on its own. */}
            <span className={cn('max-w-full', 'shrink-0', 'truncate')}>
                {name}
            </span>
        </span>
    );
}

interface ITreeLevelProps extends ITreeProps {
    /** The user can add to the folder listed (the root: always). */
    canAdd: boolean;
    depth: number;
    /** The folder listed; null: the root. */
    folder: null | string;
}

/**
 * What makes a row draggable and a place to drop on: its handlers, and
 * where the dragged row would land on it, if here.
 */
function useTreeDrag(row: IDropRow, item: IDragged | null) {
    const drag = useContext(TreeDragContext);
    const key = `${row.kind}:${row.id}:${row.parent ?? ''}`;
    const position = drag?.hint?.key === key ? drag.hint.position : null;
    if (!drag) return { position: null, props: {} };
    return {
        position,
        props: {
            draggable: item !== null,
            onDragEnd: () => {
                drag.setDragged(null);
                drag.setHint(null);
            },
            onDragLeave: () => {
                if (position) drag.setHint(null);
            },
            onDragOver: (e: React.DragEvent<HTMLElement>) => {
                if (!drag.dragged) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const at = dropPosition(
                    row.kind,
                    e.clientY - rect.top,
                    rect.height,
                );
                if (!moveFor(drag.dragged, row, at)) {
                    if (position) drag.setHint(null);
                    return;
                }
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (position !== at) drag.setHint({ key, position: at });
            },
            onDragStart: (e: React.DragEvent<HTMLElement>) => {
                if (!item) return;
                e.stopPropagation();
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', item.name);
                drag.setDragged(item);
            },
            onDrop: (e: React.DragEvent<HTMLElement>) => {
                if (!drag.dragged) return;
                e.preventDefault();
                const rect = e.currentTarget.getBoundingClientRect();
                drag.drop(
                    row,
                    dropPosition(row.kind, e.clientY - rect.top, rect.height),
                );
            },
        },
    };
}

/** How a row shows where the dragged row would land on it. */
const dropClass = (position: DropPosition | null) =>
    cn(
        position === 'before' && 'shadow-[inset_0_2px_0_var(--color-primary)]',
        position === 'after' && 'shadow-[inset_0_-2px_0_var(--color-primary)]',
        position === 'into' && 'bg-primary/10',
        position === 'into' && 'ring-1',
        position === 'into' && 'ring-primary',
    );

/** One folder's content: its folders, then its pages. */
function TreeLevel({
    canAdd,
    changes,
    depth,
    expanded,
    folder,
    onToggle,
    round,
}: ITreeLevelProps) {
    const { __ } = useI18N();
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id ?? '';
    const { data, error, loading } = useAPIQuery(
        () => api.documentsTreeGet(workspaceId, folder),
        [
            api,
            folder,
            workspaceId,
            /* effect dep */ round,
            /* effect dep */ changeCount(changes, [levelChange(folder)]),
        ],
        '@busypeople/app/pages/workspace/docs/tree:level',
    );
    const indent = { paddingLeft: `${depth * INDENT + 0.5}rem` };

    if (loading && !data) {
        return (
            <div className={cn('py-1')} style={indent}>
                <Skeleton className={cn('h-4', 'w-32')} />
            </div>
        );
    }
    if (error && !data) {
        return (
            <p
                className={cn('py-1', 'text-muted-foreground', 'text-xs')}
                style={indent}
            >
                {__('Could not load this folder.')}
            </p>
        );
    }
    if (!data) return null;
    if (depth === 0 && !data.folders.length && !data.documents.length) {
        return (
            <p
                className={cn(
                    'px-2',
                    'py-1',
                    'text-muted-foreground',
                    'text-xs',
                )}
            >
                {__('No documents yet.')}
            </p>
        );
    }
    return (
        <ul className={cn('flex', 'flex-col', 'gap-0.5')} role="group">
            {data.folders.map((f) => (
                <TreeFolder
                    canAdd={canAdd}
                    changes={changes}
                    depth={depth}
                    expanded={expanded}
                    folder={f}
                    key={f.id}
                    round={round}
                    onToggle={onToggle}
                />
            ))}
            {data.documents.map((d) => (
                <TreeDocument
                    canAdd={canAdd}
                    depth={depth}
                    document={d}
                    folder={folder}
                    key={`${d.id}:${folder ?? ''}`}
                />
            ))}
        </ul>
    );
}

/** How many shared pages are read at a time. */
const SHARED_PAGE_SIZE = 50;

/**
 * What's shared with the user inside folders they can't see, which has no
 * place in the tree otherwise: folders, opened like the tree's, and pages,
 * read 50 at a time. Hidden when there's nothing (always for workspace
 * admins, who see every folder).
 */
function SharedWithMe({ changes, expanded, onToggle, round }: ITreeProps) {
    const { __ } = useI18N();
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const workspaceId = workspace?.id ?? '';
    const [folders, setFolders] = useState<TreeFolderItem[]>([]);
    const [documents, setDocuments] = useState<DocumentsTreeDocumentOutput[]>(
        [],
    );
    const [total, setTotal] = useState(0);
    const [more, setMore] = useState(0);
    const sharedChanges = changeCount(changes, [SHARED_CHANGE]);

    // Read again from the start on a change; one more page on demand.
    useEffect(() => {
        if (!workspaceId) return;
        let cancelled = false;
        readPages(
            (range) => api.documentsSharedGet(workspaceId, range),
            (more + 1) * SHARED_PAGE_SIZE,
            (res) => res.data.documents,
        )
            .then((pages) => {
                if (cancelled) return;
                // The folders come whole with each page.
                const res = pages[pages.length - 1];
                const documents = pages.flatMap((p) => p.data.documents);
                setFolders(
                    res.data.folders.map((f) => ({
                        ...f,
                        // Unknown: it may hold something.
                        has_children: f.has_children ?? true,
                    })),
                );
                setDocuments(documents.map((d) => ({ ...d, is_link: false })));
                setTotal(contentRange(res.headers)?.total ?? documents.length);
            })
            .catch((err: unknown) => {
                if (cancelled) return;
                getLogger(
                    '@busypeople/app/pages/workspace/docs/tree:shared',
                ).debug('shared documents not read', describeError(err));
            });
        return () => {
            cancelled = true;
        };
    }, [
        api,
        getLogger,
        more,
        workspaceId,
        /* effect dep */ round,
        /* effect dep */ sharedChanges,
    ]);

    if (!folders.length && !documents.length) return null;
    return (
        <section
            aria-label={__('Shared with me')}
            className={cn(
                'border-t',
                'flex',
                'flex-col',
                'gap-0.5',
                'mt-3',
                'pt-3',
            )}
            data-slot="docs-shared"
        >
            <h3
                className={cn(
                    'font-medium',
                    'px-2',
                    'py-1',
                    'text-muted-foreground',
                    'text-xs',
                )}
            >
                {__('Shared with me')}
            </h3>
            <ul className={cn('flex', 'flex-col', 'gap-0.5')} role="group">
                {folders.map((f) => (
                    <TreeFolder
                        canAdd={false}
                        changes={changes}
                        depth={0}
                        expanded={expanded}
                        folder={f}
                        key={f.id}
                        round={round}
                        onToggle={onToggle}
                    />
                ))}
                {documents.map((d) => (
                    <TreeDocument
                        canAdd={false}
                        depth={0}
                        document={d}
                        folder={d.folder}
                        key={d.id}
                    />
                ))}
            </ul>
            {documents.length < total && (
                <button
                    className={cn(
                        'hover:bg-accent',
                        'px-2',
                        'py-1',
                        'rounded-md',
                        'text-left',
                        'text-muted-foreground',
                        'text-xs',
                    )}
                    type="button"
                    onClick={() => setMore((m) => m + 1)}
                >
                    {__('Show more')}
                </button>
            )}
        </section>
    );
}

const rowClass = (active: boolean) =>
    cn(
        'flex',
        'gap-1.5',
        'group/row',
        'hover:bg-accent',
        'items-center',
        'min-h-8',
        'min-w-0',
        'pr-1',
        'py-1',
        'rounded-md',

        active && 'bg-accent',
        active && 'font-medium',
    );

/** A row's buttons: shown on hover or focus (always on touch screens). */
const rowButton = cn(
    'data-[state=open]:opacity-100',
    'focus-visible:opacity-100',
    'group-hover/row:opacity-100',
    'md:opacity-0',
    'shrink-0',
);

/** A folder: a toggle to open it, its link, then its content when open. */
function TreeFolder({
    canAdd,
    changes,
    depth,
    expanded,
    folder,
    onToggle,
    round,
}: Omit<ITreeLevelProps, 'folder'> & {
    folder: TreeFolderItem;
}) {
    const { __ } = useI18N();
    const { pathname } = useLocation();
    const folderName = useFolderName();
    const { create } = useDocsActions();
    const { readOnly } = useWorkspaceState();
    const open = expanded.has(folder.id);
    const href = folderPath(folder.id);
    const canAddInto =
        !folder.read_only &&
        !holdsSystemFolders(folder) &&
        hasAccess(folder.access, 'edit');
    const movable =
        !folder.system &&
        !folder.read_only &&
        hasAccess(folder.access, 'manage');
    const { position, props } = useTreeDrag(
        {
            canAddInto,
            id: folder.id,
            kind: 'folder',
            parent: folder.parent,
            parentCanAdd: canAdd,
        },
        movable
            ? {
                  id: folder.id,
                  isLink: false,
                  kind: 'folder',
                  name: folderName(folder),
                  parent: folder.parent,
              }
            : null,
    );

    return (
        <li aria-expanded={open} role="treeitem">
            <div
                className={cn(rowClass(pathname === href), dropClass(position))}
                data-slot="docs-tree-folder"
                style={{ paddingLeft: `${depth * INDENT}rem` }}
                {...props}
            >
                <button
                    aria-label={open ? __('Close folder') : __('Open folder')}
                    className={cn(
                        'hover:bg-muted',
                        'rounded-sm',
                        'shrink-0',
                        'size-5',

                        !folder.has_children && 'invisible',
                    )}
                    type="button"
                    onClick={() => onToggle(folder.id)}
                >
                    <ChevronRight
                        className={cn(
                            'mx-auto',
                            'size-3.5',
                            'transition-transform',
                            open && 'rotate-90',
                        )}
                    />
                </button>
                <Link
                    className={cn(
                        'flex',
                        'flex-1',
                        'gap-1.5',
                        'items-center',
                        'min-w-0',
                    )}
                    to={href}
                >
                    {createElement(folderIcon(folder), {
                        className: cn(
                            'shrink-0',
                            'size-4',
                            'text-muted-foreground',
                        ),
                    })}
                    <span className={cn('truncate')}>{folderName(folder)}</span>
                    {folder.restricted && (
                        <Lock
                            aria-label={__('Restricted')}
                            className={cn(
                                'shrink-0',
                                'size-3',
                                'text-muted-foreground',
                            )}
                        />
                    )}
                </Link>
                {canAddInto && !readOnly && (
                    <Button
                        aria-label={__('New page in %s', folderName(folder))}
                        className={rowButton}
                        size="icon-xs"
                        title={__('New page in %s', folderName(folder))}
                        variant="ghost"
                        onClick={() => create('document', folder.id)}
                    >
                        <Plus />
                    </Button>
                )}
                <DocsItemMenu
                    className={rowButton}
                    item={folderItem(folder, folderName(folder))}
                    side="right"
                />
            </div>
            {open && (
                <TreeLevel
                    canAdd={canAddInto}
                    changes={changes}
                    depth={depth + 1}
                    expanded={expanded}
                    folder={folder.id}
                    round={round}
                    onToggle={onToggle}
                />
            )}
        </li>
    );
}

/** A page: its link, marked when linked here from its home elsewhere. */
function TreeDocument({
    canAdd,
    depth,
    document,
    folder,
}: {
    canAdd: boolean;
    depth: number;
    document: DocumentsTreeDocumentOutput;
    /** The folder it's listed in; null: the root. */
    folder: null | string;
}) {
    const { __ } = useI18N();
    const { pathname } = useLocation();
    const href = documentPath(document.id);
    const name = document.name || __('Untitled');
    // A link is reordered in its folder; a page moved by its managers.
    const movable = document.is_link
        ? canAdd
        : hasAccess(document.access, 'manage');
    const { position, props } = useTreeDrag(
        {
            canAddInto: false,
            id: document.id,
            kind: 'document',
            parent: folder,
            parentCanAdd: canAdd,
        },
        movable
            ? {
                  id: document.id,
                  isLink: document.is_link,
                  kind: 'document',
                  name,
                  parent: folder,
              }
            : null,
    );

    return (
        <li role="treeitem">
            <div
                className={cn(rowClass(pathname === href), dropClass(position))}
                data-slot="docs-tree-document"
                style={{ paddingLeft: `${depth * INDENT + 1.625}rem` }}
                {...props}
            >
                <Link
                    aria-current={pathname === href ? 'page' : undefined}
                    className={cn(
                        'flex',
                        'flex-1',
                        'gap-1.5',
                        'items-center',
                        'min-w-0',
                    )}
                    to={href}
                >
                    <FileText
                        className={cn(
                            'shrink-0',
                            'size-4',
                            'text-muted-foreground',
                        )}
                    />
                    <span className={cn('truncate')}>{name}</span>
                    <ViaAppBadges
                        created={document.created_via_app}
                        focusable={false}
                        updated={document.updated_via_app}
                    />
                    {document.is_link && (
                        <Link2
                            aria-label={__('Linked here')}
                            className={cn(
                                'shrink-0',
                                'size-3',
                                'text-muted-foreground',
                            )}
                        />
                    )}
                    {document.restricted && (
                        <Lock
                            aria-label={__('Restricted')}
                            className={cn(
                                'shrink-0',
                                'size-3',
                                'text-muted-foreground',
                            )}
                        />
                    )}
                </Link>
                <DocsItemMenu
                    className={rowButton}
                    item={documentItem(document, name)}
                    side="right"
                />
            </div>
        </li>
    );
}
