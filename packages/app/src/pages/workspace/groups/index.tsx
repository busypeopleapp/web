import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';

import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import { useIsWorkspaceAdmin } from '@busypeople/app/layouts/use-workspace-admin';
import { GroupInspector } from '@busypeople/app/pages/workspace/groups/inspector';
import type { WorkspacesGroupOutput } from '@busypeople/server/client/api';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import { Highlight } from '@busypeople/ui/components/highlight';
import { Input } from '@busypeople/ui/components/input';
import { MasterDetail } from '@busypeople/ui/components/master-detail';
import { ScrollArea } from '@busypeople/ui/components/scroll-area';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useAPIQueryPaginated from '@busypeople/ui/hooks/api/use-query-paginated';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { Plus, Search, Users } from 'lucide-react';

const PAGE_SIZE = 30;

/** Wait after typing before searching. */
const SEARCH_DELAY = 300;

/** The `id` of a group being created. */
const NEW = 'new';

type Group = WorkspacesGroupOutput;

/**
 * The workspace's groups of members, for its admins: a list searched on the
 * server, read page by page, and the one picked (`?id=`, `new` to create
 * one) in an inspector beside it, in a popup when there's no room.
 */
const WorkspaceGroups = () => {
    const { __, __n, locale } = useI18N();
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    // A read-only workspace: groups seen, none created.
    const { readOnly } = useWorkspaceState();
    // The server's rule: an admin by membership.
    const isAdmin = useIsWorkspaceAdmin({ instanceAdmins: false });
    const [params, setParams] = useSearchParams();
    const selected = params.get('id');
    const [text, setText] = useState('');
    const [search, setSearch] = useState('');
    // Opened from a link to one: shown, even narrow.
    const [popup, setPopup] = useState(() => !!params.get('id'));
    // Read again after a change.
    const [round, setRound] = useState(0);
    // The group as last saved here: shown until read again.
    const [changed, setChanged] = useState<Group | null>(null);
    const list = useRef<HTMLDivElement>(null);
    const workspaceId = workspace?.id ?? '';

    useEffect(() => {
        const timer = setTimeout(() => setSearch(text.trim()), SEARCH_DELAY);
        return () => clearTimeout(timer);
    }, [text]);

    const { done, error, items, loading, resetKey, sentinelRef, total } =
        useAPIQueryPaginated(
            (range) =>
                isAdmin
                    ? api.workspacesGroupsGet(
                          workspaceId,
                          range,
                          search || undefined,
                      )
                    : // Not theirs to see: nothing asked.
                      Promise.resolve({
                          data: { list: [] as Group[] },
                          status: 200,
                      }),
            PAGE_SIZE,
            [api, isAdmin, round, search, workspaceId],
            '@busypeople/app/pages/workspace/groups/index:groups',
        );

    // The one picked, wherever it is in the list (or not loaded yet).
    const { data: picked } = useAPIQuery(
        () =>
            isAdmin && selected && selected !== NEW
                ? api.workspacesGroupsGroupIdGet(workspaceId, selected)
                : Promise.resolve({ data: null }),
        [api, isAdmin, selected, workspaceId, /* effect dep */ round],
        '@busypeople/app/pages/workspace/groups/index:group',
    );
    const current = changed?.id === selected ? changed : (picked ?? undefined);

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

    useCompactPage({
        actions:
            isAdmin && !readOnly
                ? [{ icon: Plus, label: __('New group'), onClick: create }]
                : [],
        description: __(
            'Groups of members, to give them access to documents at once.',
        ),
        title: __('Groups'),
    });

    // The selection stays in view when moved with the keyboard.
    useEffect(() => {
        list.current
            ?.querySelector('[aria-selected="true"]')
            ?.scrollIntoView({ block: 'nearest' });
    }, [/* effect dep */ selected]);
    const move = (step: number) => {
        if (!items.length) return;
        const index = items.findIndex((g) => g.id === selected);
        const next =
            index < 0
                ? 0
                : Math.max(0, Math.min(items.length - 1, index + step));
        select(items[next].id);
    };

    if (!isAdmin) {
        return (
            <Alert>
                <AlertDescription>
                    {__('Only workspace admins can manage groups.')}
                </AlertDescription>
            </Alert>
        );
    }

    return (
        <MasterDetail
            detail={({ close }) =>
                selected === NEW && !readOnly ? (
                    <GroupInspector
                        group={null}
                        key={NEW}
                        onDeleted={() => undefined}
                        onSaved={(group) => {
                            setChanged(group);
                            setRound((r) => r + 1);
                            select(group.id);
                        }}
                    />
                ) : (
                    current && (
                        <GroupInspector
                            group={current}
                            highlight={search}
                            key={current.id}
                            onDeleted={() => {
                                setChanged(null);
                                setRound((r) => r + 1);
                                select(null);
                                close();
                            }}
                            onSaved={(group) => {
                                setChanged(group);
                                setRound((r) => r + 1);
                            }}
                        />
                    )
                )
            }
            detailLabel={
                selected === NEW
                    ? __('New group')
                    : (current?.name ?? __('Group'))
            }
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
                    <Users className={cn('size-5')} />
                    {__('Pick a group to change it, or create one.')}
                    {!readOnly && (
                        <Button size="sm" variant="outline" onClick={create}>
                            <Plus className={cn('size-4')} />
                            {__('New group')}
                        </Button>
                    )}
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
                                aria-label={__('Search groups')}
                                className={cn('pl-8')}
                                placeholder={__('Search by name…')}
                                type="search"
                                value={text}
                                onChange={(e) => setText(e.target.value)}
                            />
                        </div>
                        {total !== null && (
                            <span
                                className={cn(
                                    'ml-auto',
                                    'tabular-nums',
                                    'text-muted-foreground',
                                    'text-xs',
                                )}
                                data-slot="groups-count"
                            >
                                {__n(
                                    '%s group',
                                    '%s groups',
                                    total,
                                    total.toLocaleString(locale.luxonCode),
                                )}
                            </span>
                        )}
                    </div>
                    <ScrollArea
                        className={cn('flex-1', 'min-h-0')}
                        key={resetKey}
                    >
                        <div
                            aria-activedescendant={
                                selected ? `group-${selected}` : undefined
                            }
                            aria-label={__('Groups')}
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
                                } else if (e.key === 'Enter' && selected) {
                                    e.preventDefault();
                                    open();
                                }
                            }}
                        >
                            {items.map((g) => (
                                <div
                                    aria-selected={g.id === selected}
                                    className={cn(
                                        '@md:grid-cols-[minmax(0,1fr)_auto]',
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
                                    )}
                                    data-slot="group-row"
                                    id={`group-${g.id}`}
                                    key={g.id}
                                    role="option"
                                    onClick={() => {
                                        select(g.id);
                                        list.current?.focus();
                                        open();
                                    }}
                                >
                                    <span
                                        className={cn(
                                            'flex',
                                            'flex-col',
                                            'min-w-0',
                                        )}
                                    >
                                        <span
                                            className={cn(
                                                'font-medium',
                                                'truncate',
                                            )}
                                        >
                                            <Highlight
                                                query={search}
                                                text={g.name}
                                            />
                                        </span>
                                        {g.description && (
                                            <span
                                                className={cn(
                                                    'text-muted-foreground',
                                                    'text-xs',
                                                    'truncate',
                                                )}
                                                title={g.description}
                                            >
                                                {g.description}
                                            </span>
                                        )}
                                    </span>
                                    <span
                                        className={cn(
                                            '@md:block',
                                            'hidden',
                                            'tabular-nums',
                                            'text-muted-foreground',
                                            'text-right',
                                            'text-xs',
                                        )}
                                    >
                                        {__n(
                                            '%s member',
                                            '%s members',
                                            g.members_count,
                                            g.members_count.toLocaleString(
                                                locale.luxonCode,
                                            ),
                                        )}
                                    </span>
                                </div>
                            ))}
                            {loading &&
                                Array.from({ length: 5 }, (_, i) => (
                                    <div
                                        className={cn('px-4', 'py-2')}
                                        key={`skeleton_${i}`}
                                    >
                                        <Skeleton className={cn('h-8')} />
                                    </div>
                                ))}
                            {!loading && !error && items.length === 0 && (
                                <p
                                    className={cn(
                                        'p-6',
                                        'text-center',
                                        'text-muted-foreground',
                                        'text-sm',
                                    )}
                                >
                                    {search
                                        ? __('No groups match.')
                                        : __('No groups yet.')}
                                </p>
                            )}
                            {error && (
                                <Alert
                                    className={cn('m-3', 'w-auto')}
                                    variant="destructive"
                                >
                                    <AlertTitle>{__('Error')}</AlertTitle>
                                    <AlertDescription>
                                        {__(
                                            'An error occurred while loading groups.',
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

export default WorkspaceGroups;
