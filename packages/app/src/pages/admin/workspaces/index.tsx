import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';

import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import { ManagedBadge } from '@busypeople/app/pages/admin/managed';
import { WorkspaceInspector } from '@busypeople/app/pages/admin/workspaces/inspector';
import {
    keepLocale,
    parsePurgeDays,
    PURGE_DAYS_SETTING,
    type WorkspaceFilter,
} from '@busypeople/app/pages/admin/workspaces/schema';
import usePurgeLabel from '@busypeople/app/pages/admin/workspaces/use-purge-label';
import { parseWorkspaceState } from '@busypeople/lib/workspaces/state';
import {
    PlansGetOrderEnum,
    type WorkspacesWorkspaceOutput,
} from '@busypeople/server/client/api';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { Badge } from '@busypeople/ui/components/badge';
import { Button } from '@busypeople/ui/components/button';
import { Highlight } from '@busypeople/ui/components/highlight';
import { Input } from '@busypeople/ui/components/input';
import { MasterDetail } from '@busypeople/ui/components/master-detail';
import { ScrollArea } from '@busypeople/ui/components/scroll-area';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import {
    ToggleGroup,
    ToggleGroupItem,
} from '@busypeople/ui/components/toggle-group';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useAPIQueryAll from '@busypeople/ui/hooks/api/use-query-all';
import useAPIQueryPaginated from '@busypeople/ui/hooks/api/use-query-paginated';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Building2, Plus, Search } from 'lucide-react';

const PAGE_SIZE = 30;
/** The `id` of a workspace being created. */
const NEW = 'new';
/** How long typing waits before searching, in milliseconds. */
const SEARCH_DELAY = 300;

type Workspace = WorkspacesWorkspaceOutput;

/** How many workspaces of the same name are looked through for one. */
const SAME_NAME = 100;

/**
 * A workspace not in the pages read yet (a link to it): read alone. Its
 * language only comes with the list, so it is looked up there by its name;
 * without it, the workspace is still shown.
 */
const LoadedWorkspace = ({
    children,
    id,
}: {
    children: (workspace: Workspace) => React.ReactNode;
    id: string;
}) => {
    const { __ } = useI18N();
    const { workspaces: api } = useAPI();
    const { data, error } = useAPIQuery(
        async () => {
            const res = await api.workspacesIdGet(id);
            if (res.data.locale) return res;
            const listed = await api
                .workspacesGet(`items=0-${SAME_NAME - 1}`, res.data.name)
                .then(({ data: { list } }) => list.find((w) => w.id === id))
                .catch(() => undefined);
            return listed
                ? { ...res, data: keepLocale(res.data, listed) }
                : res;
        },
        [api, id],
        '@busypeople/app/pages/admin/workspaces:workspace',
    );
    // Deleted (only the list returns those) or gone.
    if (error) {
        return (
            <p
                className={cn(
                    'p-6',
                    'text-center',
                    'text-muted-foreground',
                    'text-sm',
                )}
            >
                {__('This workspace is not in use. Find it in the list.')}
            </p>
        );
    }
    return data ? children(data) : <Skeleton className={cn('h-96', 'm-5')} />;
};

/**
 * The workspaces as a list (name, then slug, plan and storage when there's
 * room), read page by page, and the one picked, or a new one, in an
 * inspector beside it: in a popup when there's no room. `?id=` is the one
 * open, `new` for a new one.
 */
const Workspaces = () => {
    const { __, __n, __p, locale } = useI18N();
    const {
        plans: plansApi,
        settings: settingsApi,
        storages: storagesApi,
        workspaces: api,
    } = useAPI();
    const [filter, setFilter] = useState<WorkspaceFilter>('all');
    const [params, setParams] = useSearchParams();
    const selected = params.get('id');
    const [text, setText] = useState('');
    const [search, setSearch] = useState('');
    // Opened from a link to one (or to a new one): shown, even narrow.
    const [popup, setPopup] = useState(() => !!params.get('id'));
    const list = useRef<HTMLDivElement>(null);

    // Typing searches once it pauses.
    useEffect(() => {
        const timer = setTimeout(() => setSearch(text.trim()), SEARCH_DELAY);
        return () => clearTimeout(timer);
    }, [text]);

    // Read again from the start (deleted, restored, refused): the list as
    // the server has it.
    const [listRound, setListRound] = useState(0);
    const { done, error, items, loading, resetKey, sentinelRef, total } =
        useAPIQueryPaginated(
            (range) =>
                api.workspacesGet(
                    range,
                    search || undefined,
                    undefined,
                    // Filtered by the server: right pages and total. All of
                    // them: those in use first, the deleted ones last.
                    filter === 'all' ? undefined : filter === 'deleted',
                ),
            PAGE_SIZE,
            [api, search, filter, /* effect dep */ listRound],
            '@busypeople/app/pages/admin/workspaces:workspaces',
        );
    const { items: plans } = useAPIQueryAll(
        (range) => plansApi.plansGet(range, undefined, PlansGetOrderEnum.Name),
        [plansApi],
        '@busypeople/app/pages/admin/workspaces:plans',
    );
    const { data: storagesData } = useAPIQuery(
        () => storagesApi.storagesGet(),
        [storagesApi],
        '@busypeople/app/pages/admin/workspaces:storages',
    );
    const storages = storagesData?.list ?? [];
    // How long a deleted workspace is kept: read once, with the list.
    const { data: purgeSetting } = useAPIQuery(
        () => settingsApi.settingsKeyGet(PURGE_DAYS_SETTING),
        [settingsApi],
        '@busypeople/app/pages/admin/workspaces:purge-days',
    );
    const purgeDays = parsePurgeDays(purgeSetting?.value);
    const purgeLabel = usePurgeLabel(purgeDays);

    // Saved or created here: shown at once, without reading again.
    const [saved, setSaved] = useState<ReadonlyMap<string, Workspace>>(
        new Map(),
    );
    const [created, setCreated] = useState<Workspace[]>([]);
    const shown = useMemo(() => {
        const read = (items as Workspace[]).map((w) => saved.get(w.id) ?? w);
        // Created here: in use, so not among the deleted ones.
        const fresh =
            filter === 'deleted'
                ? []
                : created
                      .filter((w) => !read.some((r) => r.id === w.id))
                      .map((w) => saved.get(w.id) ?? w);
        return [...fresh, ...read];
    }, [created, filter, items, saved]);
    const current = shown.find((w) => w.id === selected);

    const select = (id: null | string) =>
        setParams(
            (p) => {
                if (id) p.set('id', id);
                else p.delete('id');
                return p;
            },
            { replace: true },
        );
    const create = () => {
        select(NEW);
        setPopup(true);
    };
    const onSaved = (workspace: Workspace) => {
        setSaved((all) => new Map(all).set(workspace.id, workspace));
        if (!shown.some((w) => w.id === workspace.id)) {
            setCreated((all) => [workspace, ...all]);
        }
        select(workspace.id);
    };

    useCompactPage({
        actions: [{ icon: Plus, label: __('Create'), onClick: create }],
        description: __('Manage workspaces on this instance.'),
        title: __('Workspaces'),
    });

    // The selection stays in view when moved with the keyboard.
    useEffect(() => {
        list.current
            ?.querySelector('[aria-selected="true"]')
            ?.scrollIntoView({ block: 'nearest' });
    }, [/* effect dep */ selected]);
    const move = (step: number) => {
        if (!shown.length) return;
        const index = shown.findIndex((w) => w.id === selected);
        const next =
            index < 0
                ? 0
                : Math.max(0, Math.min(shown.length - 1, index + step));
        select(shown[next].id);
    };

    const planName = (id?: null | string) =>
        id ? (plans.find((p) => p.id === id)?.name ?? null) : null;
    const storageName = (id?: null | string) =>
        id ? (storages.find((s) => s.id === id)?.name ?? null) : null;

    const inspector = (workspace: null | Workspace, close: () => void) => (
        <WorkspaceInspector
            highlight={search}
            key={
                workspace ? `${workspace.id}|${JSON.stringify(workspace)}` : NEW
            }
            plans={plans}
            purgeDays={purgeDays}
            storages={storages}
            workspace={workspace}
            onChanged={(w) => setSaved((all) => new Map(all).set(w.id, w))}
            onReload={() => {
                setSaved(new Map());
                setCreated([]);
                setListRound((r) => r + 1);
            }}
            onSaved={(w) => {
                onSaved(w);
                close();
            }}
        />
    );

    return (
        <MasterDetail
            detail={({ close }) =>
                selected === NEW
                    ? inspector(null, close)
                    : current
                      ? inspector(current, close)
                      : selected && (
                            <LoadedWorkspace id={selected}>
                                {(w) => inspector(w, close)}
                            </LoadedWorkspace>
                        )
            }
            detailLabel={current?.name ?? __('New workspace')}
            empty={
                <div
                    className={cn(
                        'flex',
                        'flex-col',
                        'gap-3',
                        'items-center',
                        'justify-center',
                        'min-h-48',
                        'p-6',
                        'text-center',
                        'text-muted-foreground',
                        'text-sm',
                    )}
                >
                    <Building2 className={cn('size-5')} />
                    {__('Pick a workspace to change it, or create one.')}
                    <Button size="sm" variant="outline" onClick={create}>
                        <Plus className={cn('size-4')} />
                        {__('New workspace')}
                    </Button>
                </div>
            }
            list={({ open }) => (
                <div
                    className={cn(
                        '@container',
                        'bg-card',
                        'border',
                        'flex',
                        'flex-col',
                        'min-h-96',
                        'overflow-hidden',
                        'rounded-xl',
                    )}
                >
                    <div
                        className={cn(
                            'border-b',
                            'flex',
                            'flex-wrap',
                            'gap-3',
                            'items-center',
                            'p-3',
                        )}
                    >
                        <div className={cn('flex-1', 'min-w-48', 'relative')}>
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
                                aria-label={__('Search workspaces')}
                                className={cn('pl-8')}
                                placeholder={__('Search by name…')}
                                type="search"
                                value={text}
                                onChange={(e) => setText(e.target.value)}
                            />
                        </div>
                        <ToggleGroup
                            aria-label={__p('workspaces-filter', 'Show')}
                            className={cn('text-xs')}
                            type="single"
                            value={filter}
                            onValueChange={(v) => {
                                if (v) setFilter(v as WorkspaceFilter);
                            }}
                        >
                            <ToggleGroupItem value="all">
                                {__p('workspaces', 'All')}
                            </ToggleGroupItem>
                            <ToggleGroupItem value="in-use">
                                {__p('workspaces', 'In use')}
                            </ToggleGroupItem>
                            <ToggleGroupItem value="deleted">
                                {__p('workspaces', 'Deleted')}
                            </ToggleGroupItem>
                        </ToggleGroup>
                        <span
                            className={cn(
                                'ml-auto',
                                'tabular-nums',
                                'text-muted-foreground',
                                'text-xs',
                            )}
                        >
                            {__n(
                                '%s workspace',
                                '%s workspaces',
                                total ?? shown.length,
                                (total ?? shown.length).toLocaleString(
                                    locale.luxonCode,
                                ),
                            )}
                        </span>
                    </div>
                    <ScrollArea
                        className={cn('flex-1', 'min-h-0')}
                        key={resetKey}
                    >
                        <div
                            aria-activedescendant={
                                current ? `workspace-${current.id}` : undefined
                            }
                            aria-label={__('Workspaces')}
                            className={cn('outline-none', 'py-2')}
                            ref={list}
                            role="listbox"
                            tabIndex={0}
                            onKeyDown={(e) => {
                                if (
                                    e.key === 'ArrowDown' ||
                                    e.key === 'ArrowUp'
                                ) {
                                    e.preventDefault();
                                    move(e.key === 'ArrowDown' ? 1 : -1);
                                } else if (e.key === 'Enter' && current) {
                                    e.preventDefault();
                                    open();
                                }
                            }}
                        >
                            {shown.map((w) => {
                                const plan = planName(w.plan);
                                const storage = storageName(w.storage);
                                const purge = purgeLabel(w);
                                const state = parseWorkspaceState(w.state);
                                return (
                                    <div
                                        aria-selected={w.id === selected}
                                        className={cn(
                                            '@4xl:grid-cols-[minmax(0,1fr)_minmax(0,12rem)_minmax(0,10rem)_minmax(0,10rem)]',
                                            '@md:grid-cols-[minmax(0,1fr)_minmax(0,12rem)]',
                                            'aria-selected:bg-accent',
                                            'aria-selected:border-foreground',
                                            'border-l-2',
                                            'border-transparent',
                                            'cursor-pointer',
                                            'gap-3',
                                            'grid',
                                            'grid-cols-[minmax(0,1fr)]',
                                            'hover:bg-accent/60',
                                            'items-center',
                                            'px-4',
                                            'py-2',
                                            'text-sm',

                                            purge && 'text-muted-foreground',
                                        )}
                                        data-deleted={purge ? true : undefined}
                                        data-slot="workspace-row"
                                        id={`workspace-${w.id}`}
                                        key={w.id}
                                        role="option"
                                        onClick={() => {
                                            select(w.id);
                                            list.current?.focus();
                                            open();
                                        }}
                                    >
                                        <span
                                            className={cn(
                                                'flex',
                                                'gap-2',
                                                'items-center',
                                                'min-w-0',
                                            )}
                                        >
                                            <span
                                                className={cn(
                                                    'font-medium',
                                                    'truncate',
                                                    purge && 'line-through',
                                                )}
                                                title={w.description || w.name}
                                            >
                                                <Highlight
                                                    query={search}
                                                    text={w.name}
                                                />
                                            </span>
                                            {purge && (
                                                <Badge
                                                    className={cn('shrink-0')}
                                                    title={purge}
                                                    variant="destructive"
                                                >
                                                    {__p(
                                                        'workspace',
                                                        'Deleted',
                                                    )}
                                                </Badge>
                                            )}
                                            {purge && (
                                                <span
                                                    className={cn(
                                                        'shrink-0',
                                                        'text-xs',
                                                    )}
                                                >
                                                    {purge}
                                                </span>
                                            )}
                                            {/* Nothing for an active one. */}
                                            {!purge && state !== 'active' && (
                                                <Badge
                                                    className={cn('shrink-0')}
                                                    data-state={state}
                                                    variant={
                                                        state === 'locked'
                                                            ? 'destructive'
                                                            : 'secondary'
                                                    }
                                                >
                                                    {state === 'locked'
                                                        ? __p(
                                                              'workspace-state',
                                                              'Locked',
                                                          )
                                                        : __p(
                                                              'workspace-state',
                                                              'Read-only',
                                                          )}
                                                </Badge>
                                            )}
                                            {w.managed && <ManagedBadge />}
                                        </span>
                                        {/* Room enough: its slug, then its
                                            plan and storage. */}
                                        <span
                                            className={cn(
                                                '@md:block',
                                                'font-mono',
                                                'hidden',
                                                'text-muted-foreground',
                                                'text-xs',
                                                'truncate',
                                            )}
                                        >
                                            {w.slug}
                                        </span>
                                        <span
                                            className={cn(
                                                '@4xl:block',
                                                'hidden',
                                                'text-xs',
                                                'truncate',

                                                !plan &&
                                                    'text-muted-foreground',
                                            )}
                                        >
                                            {plan ?? __p('plan', 'Unlimited')}
                                        </span>
                                        <span
                                            className={cn(
                                                '@4xl:block',
                                                'hidden',
                                                'text-muted-foreground',
                                                'text-xs',
                                                'truncate',
                                            )}
                                        >
                                            {storage ?? __('No storage')}
                                        </span>
                                    </div>
                                );
                            })}
                            {loading &&
                                Array.from({ length: 4 }, (_, i) => (
                                    <Skeleton
                                        className={cn('h-6', 'mx-4', 'my-2')}
                                        key={`skeleton_${i}`}
                                    />
                                ))}
                            {!loading && !error && !shown.length && (
                                <p
                                    className={cn(
                                        'p-6',
                                        'text-center',
                                        'text-muted-foreground',
                                        'text-sm',
                                    )}
                                >
                                    {search
                                        ? __('No workspaces match.')
                                        : __('No workspaces found.')}
                                </p>
                            )}
                            {error && (
                                <Alert
                                    className={cn('mx-4', 'w-auto')}
                                    variant="destructive"
                                >
                                    <AlertTitle>{__('Error')}</AlertTitle>
                                    <AlertDescription>
                                        {__(
                                            'An error occurred while loading workspaces.',
                                        )}
                                    </AlertDescription>
                                </Alert>
                            )}
                            {!done && (
                                <div className={cn('h-1')} ref={sentinelRef} />
                            )}
                        </div>
                    </ScrollArea>
                </div>
            )}
            popup={popup}
            onPopupChange={setPopup}
        />
    );
};

export default Workspaces;
