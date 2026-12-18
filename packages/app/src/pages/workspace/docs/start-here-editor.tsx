import * as React from 'react';
import { Link } from 'react-router';

import { readOnlyPath } from '@busypeople/app/pages/workspace/docs/use-docs';
import { describeError } from '@busypeople/lib/error/describe';
import { getServiceError } from '@busypeople/lib/error/service.error';
import type {
    DocumentsSearchResultOutput,
    DocumentsStartHerePageOutput,
} from '@busypeople/server/client/api';
import { Badge } from '@busypeople/ui/components/badge';
import { Button } from '@busypeople/ui/components/button';
import { Input } from '@busypeople/ui/components/input';
import {
    Popover,
    PopoverAnchor,
    PopoverContent,
} from '@busypeople/ui/components/popover';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import {
    closestCenter,
    DndContext,
    type DragEndEvent,
    KeyboardSensor,
    PointerSensor,
    useSensor,
    useSensors,
} from '@dnd-kit/core';
import {
    arrayMove,
    SortableContext,
    sortableKeyboardCoordinates,
    useSortable,
    verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { FileText, GripVertical, Search, X } from 'lucide-react';
import { toast } from 'sonner';

type Page = DocumentsStartHerePageOutput;

/** How many search results are offered. */
const RESULTS = 8;
/** Typed this many characters, the search runs. */
const SEARCH_FROM = 2;

/** Where a reading list lives: the workspace's, a group's, a project's. */
export interface IStartHereList {
    /** Every page of it, trashed ones included. */
    list: () => Promise<{ data: { list: Page[] } }>;
    /** Puts these pages first, in this order. */
    order: (ids: string[]) => Promise<unknown>;
    pin: (documentId: string) => Promise<unknown>;
    unpin: (documentId: string) => Promise<unknown>;
}

/**
 * A reading list for newcomers, for those who manage it: its pages in
 * their order (dragged by their handle, or moved with the keyboard), each
 * to open or take out, trashed ones greyed out, and a search to add one.
 */
export function StartHereEditor({
    list: source,
    listKey,
}: {
    list: IStartHereList;
    /** Which list it is (its owner's id): read again when it changes. */
    listKey: string;
}) {
    const { __ } = useI18N();
    const { getLogger } = useLogger();
    // A read-only workspace: the list shown, not changed.
    const { readOnly } = useWorkspaceState();
    const [pages, setPages] = React.useState<null | Page[]>(null);
    const [round, setRound] = React.useState(0);
    const reload = () => setRound((r) => r + 1);
    const log = (what: string, err: unknown) =>
        getLogger(
            '@busypeople/app/pages/workspace/docs/start-here-editor',
        ).debug(what, describeError(err));
    // The latest functions, read when the list is.
    const sourceRef = React.useRef(source);
    React.useEffect(() => {
        sourceRef.current = source;
    });

    React.useEffect(() => {
        let cancelled = false;
        sourceRef.current
            .list()
            .then((r) => !cancelled && setPages(r.data.list))
            .catch((err: unknown) => {
                getLogger(
                    '@busypeople/app/pages/workspace/docs/start-here-editor',
                ).debug('failed to read the list', describeError(err));
                if (!cancelled) setPages([]);
            });
        return () => {
            cancelled = true;
        };
    }, [getLogger, /* effect dep */ listKey, /* effect dep */ round]);

    const failed = (err: unknown, fallback: string) =>
        toast.error(getServiceError(err)?.message ?? fallback);

    const pin = async (page: { id: string; name: string }) => {
        try {
            await source.pin(page.id);
        } catch (err) {
            log('failed to pin a page', err);
            failed(err, __('%s could not be added.', page.name));
        }
        reload();
    };
    const unpin = async (page: Page) => {
        try {
            await source.unpin(page.id);
        } catch (err) {
            log('failed to unpin a page', err);
            failed(err, __('%s could not be taken out.', page.name));
        }
        reload();
    };

    const sensors = useSensors(
        useSensor(PointerSensor),
        useSensor(KeyboardSensor, {
            coordinateGetter: sortableKeyboardCoordinates,
        }),
    );
    const onDragEnd = ({ active, over }: DragEndEvent) => {
        if (!pages || !over || active.id === over.id) return;
        const ids = pages.map((p) => p.id);
        const from = ids.indexOf(String(active.id));
        const to = ids.indexOf(String(over.id));
        if (from < 0 || to < 0) return;
        const moved = arrayMove(pages, from, to);
        setPages(moved);
        // Up to the last place changed: the others keep their order.
        source
            .order(moved.slice(0, Math.max(from, to) + 1).map((p) => p.id))
            .catch((err: unknown) => {
                log('failed to order the list', err);
                failed(err, __('The new order could not be saved.'));
                reload();
            });
    };

    return (
        <div
            className={cn('flex', 'flex-col', 'gap-3')}
            data-slot="start-here-editor"
        >
            {!readOnly && (
                <PageSearch
                    pinned={new Set(pages?.map((p) => p.id))}
                    onPicked={(p) => void pin(p)}
                />
            )}
            {!pages ? (
                <div className={cn('flex', 'flex-col', 'gap-2')}>
                    <Skeleton className={cn('h-8')} />
                    <Skeleton className={cn('h-8')} />
                </div>
            ) : !pages.length ? (
                <p className={cn('text-muted-foreground', 'text-sm')}>
                    {readOnly
                        ? __('No page yet.')
                        : __('No page yet: search for one above.')}
                </p>
            ) : (
                <ol className={cn('flex', 'flex-col', 'gap-0.5')}>
                    <DndContext
                        collisionDetection={closestCenter}
                        sensors={sensors}
                        onDragEnd={onDragEnd}
                    >
                        <SortableContext
                            items={pages.map((p) => p.id)}
                            strategy={verticalListSortingStrategy}
                        >
                            {pages.map((page, index) => (
                                <PageRow
                                    index={index}
                                    key={page.id}
                                    page={page}
                                    onUnpin={
                                        readOnly
                                            ? undefined
                                            : () => void unpin(page)
                                    }
                                />
                            ))}
                        </SortableContext>
                    </DndContext>
                </ol>
            )}
        </div>
    );
}

function PageRow({
    index,
    onUnpin,
    page,
}: {
    index: number;
    /** None: read only, neither moved nor taken out. */
    onUnpin?: () => void;
    page: Page;
}) {
    const { __ } = useI18N();
    const {
        attributes,
        isDragging,
        listeners,
        setActivatorNodeRef,
        setNodeRef,
        transform,
        transition,
    } = useSortable({ disabled: !onUnpin, id: page.id });
    const name = page.name || __('Untitled');
    const trashed = !!page.trashed_at;

    return (
        <li
            className={cn(
                'bg-background',
                'flex',
                'gap-2',
                'items-center',
                'px-2',
                'py-1',
                'rounded-md',
                'text-sm',

                isDragging && ['relative', 'shadow-md', 'z-10'],
            )}
            data-slot="start-here-row"
            ref={setNodeRef}
            style={{
                transform: CSS.Translate.toString(transform),
                transition,
            }}
        >
            {onUnpin && (
                <button
                    aria-label={__('Move %s', name)}
                    className={cn('cursor-grab', 'text-muted-foreground')}
                    ref={setActivatorNodeRef}
                    type="button"
                    {...attributes}
                    {...listeners}
                >
                    <GripVertical aria-hidden className={cn('size-4')} />
                </button>
            )}
            <span
                className={cn(
                    'shrink-0',
                    'tabular-nums',
                    'text-muted-foreground',
                    'text-xs',
                    'w-5',
                )}
            >
                {index + 1}.
            </span>
            {trashed ? (
                <span
                    className={cn(
                        'flex-1',
                        'min-w-0',
                        'text-muted-foreground',
                        'truncate',
                    )}
                >
                    {name}
                </span>
            ) : (
                <Link
                    className={cn(
                        'flex-1',
                        'hover:underline',
                        'min-w-0',
                        'truncate',
                    )}
                    to={readOnlyPath(page.id)}
                >
                    {name}
                </Link>
            )}
            {trashed && <Badge variant="secondary">{__('In trash')}</Badge>}
            {onUnpin && (
                <Button
                    aria-label={__('Take %s out', name)}
                    size="icon-sm"
                    title={__('Take %s out', name)}
                    type="button"
                    variant="ghost"
                    onClick={onUnpin}
                >
                    <X className={cn('size-4')} />
                </Button>
            )}
        </li>
    );
}

/** A search among the workspace's pages, to add one to the list. */
function PageSearch({
    onPicked,
    pinned,
}: {
    onPicked: (page: DocumentsSearchResultOutput) => void;
    pinned: Set<string>;
}) {
    const { __ } = useI18N();
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const [query, setQuery] = React.useState('');
    const [results, setResults] = React.useState<
        DocumentsSearchResultOutput[] | null
    >(null);
    const workspaceId = workspace?.id ?? '';
    const q = query.trim();

    React.useEffect(() => {
        if (q.length < SEARCH_FROM || !workspaceId) {
            setResults(null);
            return;
        }
        let cancelled = false;
        const timer = setTimeout(() => {
            api.documentsSearchGet(workspaceId, q, `items=0-${RESULTS - 1}`)
                .then((r) => !cancelled && setResults(r.data.list))
                .catch(() => !cancelled && setResults([]));
        }, 250);
        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [api, q, workspaceId]);

    const offered = results?.filter((r) => !pinned.has(r.id));
    return (
        <Popover open={!!offered}>
            <PopoverAnchor asChild>
                <div className={cn('relative')}>
                    <Search
                        aria-hidden
                        className={cn(
                            '-translate-y-1/2',
                            'absolute',
                            'left-2.5',
                            'size-4',
                            'text-muted-foreground',
                            'top-1/2',
                        )}
                    />
                    <Input
                        aria-label={__('Add a page')}
                        className={cn('pl-8')}
                        placeholder={__('Add a page…')}
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        onKeyDown={(e) => e.key === 'Escape' && setQuery('')}
                    />
                </div>
            </PopoverAnchor>
            <PopoverContent
                align="start"
                className={cn('p-1', 'w-(--radix-popover-trigger-width)')}
                onEscapeKeyDown={() => setQuery('')}
                onInteractOutside={() => setQuery('')}
                onOpenAutoFocus={(e) => e.preventDefault()}
            >
                {!offered?.length ? (
                    <p
                        className={cn(
                            'px-2',
                            'py-1.5',
                            'text-muted-foreground',
                            'text-sm',
                        )}
                    >
                        {__('No page found.')}
                    </p>
                ) : (
                    <ul className={cn('flex', 'flex-col')}>
                        {offered.map((r) => (
                            <li key={r.id}>
                                <button
                                    className={cn(
                                        'flex',
                                        'gap-2',
                                        'hover:bg-accent',
                                        'items-center',
                                        'px-2',
                                        'py-1.5',
                                        'rounded-sm',
                                        'text-left',
                                        'text-sm',
                                        'w-full',
                                    )}
                                    type="button"
                                    onClick={() => {
                                        onPicked(r);
                                        setQuery('');
                                    }}
                                >
                                    <FileText
                                        aria-hidden
                                        className={cn(
                                            'shrink-0',
                                            'size-4',
                                            'text-muted-foreground',
                                        )}
                                    />
                                    <span className={cn('truncate')}>
                                        {r.name || __('Untitled')}
                                    </span>
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </PopoverContent>
        </Popover>
    );
}
