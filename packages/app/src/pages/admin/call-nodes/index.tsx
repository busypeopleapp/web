import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';

import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import { NodeBadges } from '@busypeople/app/pages/admin/call-nodes/badges';
import {
    NewNodeInspector,
    NodeInspector,
} from '@busypeople/app/pages/admin/call-nodes/inspector';
import {
    type INewNodeKey,
    NodeKeyDialog,
} from '@busypeople/app/pages/admin/call-nodes/key-dialog';
import { CallKey } from '@busypeople/app/pages/admin/call-nodes/keys-section';
import {
    type CallNodeKind,
    embeddedTakesCalls,
} from '@busypeople/app/pages/admin/call-nodes/nodes';
import { useCallNodes } from '@busypeople/app/pages/admin/call-nodes/use-call-nodes';
import type { CallnodesNodeOutput } from '@busypeople/server/client/api';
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
import { RelativeTime } from '@busypeople/ui/components/relative-time';
import { ScrollArea } from '@busypeople/ui/components/scroll-area';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import {
    ToggleGroup,
    ToggleGroupItem,
} from '@busypeople/ui/components/toggle-group';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import {
    KeyRound,
    List,
    PhoneCall,
    Plus,
    Radio,
    Search,
    Waypoints,
} from 'lucide-react';

/** The `id` of a node being added. */
const NEW = 'new';

/** What is missing from a cell: not known, or not for this kind. */
const NONE = '–';

/**
 * The servers of the calls (SFUs and TURN servers): a list read again every
 * few seconds, and the one picked, or a new one, beside it. `?id=` is the
 * one open, `new` for a new one; `?view=keys` shows the keys of the calls.
 */
const CallNodes = () => {
    const { __, __n, __p } = useI18N();
    const [params, setParams] = useSearchParams();
    const selected = params.get('id');
    const showKeys = params.get('view') === 'keys';
    const [search, setSearch] = useState('');
    const [kind, setKind] = useState<'all' | CallNodeKind>('all');
    // Opened from a link to one: shown, even narrow.
    const [popup, setPopup] = useState(() => !!params.get('id'));
    // Held here only, and dropped once its dialog is closed.
    const [made, setMade] = useState<INewNodeKey | null>(null);
    const list = useRef<HTMLDivElement>(null);
    const { keys, nodes, put, refresh, remove, stale } = useCallNodes();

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
        setParams(
            (p) => {
                p.delete('view');
                p.set('id', NEW);
                return p;
            },
            { replace: true },
        );
        setPopup(true);
    };

    useCompactPage({
        actions: [{ icon: Plus, label: __('Add a node'), onClick: create }],
        description: __('The servers that carry the calls, and their keys.'),
        title: __('Call nodes'),
        views: [
            {
                active: !showKeys,
                href: '/instance/nodes',
                icon: List,
                label: __p('call-nodes-view', 'Nodes'),
            },
            {
                active: showKeys,
                href: '/instance/nodes?view=keys',
                icon: KeyRound,
                label: __p('call-nodes-view', 'Keys'),
            },
        ],
    });

    const shown = useMemo(() => {
        const words = search.trim().toLowerCase();
        return (nodes ?? [])
            .filter((n) => !words || n.name.toLowerCase().includes(words))
            .filter((n) => kind === 'all' || n.kind === kind)
            .sort(
                (a, b) =>
                    a.kind.localeCompare(b.kind) ||
                    a.name.localeCompare(b.name, undefined, { numeric: true }),
            );
    }, [kind, nodes, search]);
    const current = nodes?.find((n) => n.id === selected);

    // The selection stays in view when moved with the keyboard.
    useEffect(() => {
        list.current
            ?.querySelector('[aria-selected="true"]')
            ?.scrollIntoView({ block: 'nearest' });
    }, [/* effect dep */ selected]);
    const move = (step: number) => {
        if (!shown.length) return;
        const index = shown.findIndex((n) => n.id === selected);
        select(
            shown[
                index < 0
                    ? 0
                    : Math.max(0, Math.min(shown.length - 1, index + step))
            ].id,
        );
    };

    if (!nodes) {
        return stale ? (
            <Alert variant="destructive">
                <AlertTitle>{__('Error')}</AlertTitle>
                <AlertDescription>
                    {__('Failed to load the call nodes.')}
                </AlertDescription>
            </Alert>
        ) : (
            <Skeleton className={cn('h-96', 'rounded-xl')} />
        );
    }

    const notices = (
        <>
            {stale && (
                <Alert variant="warning">
                    <AlertDescription>
                        {__(
                            'The last read failed: this may be out of date. Trying again…',
                        )}
                    </AlertDescription>
                </Alert>
            )}
            {!showKeys && embeddedTakesCalls(nodes) && (
                <Alert>
                    <AlertDescription>
                        {__(
                            'The SFU embedded in the server takes every call: the other SFUs aren’t used until SFU_EMBEDDED is turned off.',
                        )}
                    </AlertDescription>
                </Alert>
            )}
        </>
    );

    if (showKeys) {
        return (
            <div className={cn('flex', 'flex-col', 'gap-4', 'max-w-3xl')}>
                {notices}
                {keys?.map((key) => (
                    <CallKey
                        item={key}
                        key={key.kind}
                        nodes={nodes}
                        onChanged={() => void refresh()}
                    />
                )) ??
                    (!stale && (
                        <Skeleton className={cn('h-64', 'rounded-xl')} />
                    ))}
            </div>
        );
    }

    return (
        <div className={cn('flex', 'flex-1', 'flex-col', 'gap-4', 'min-h-0')}>
            {notices}
            <MasterDetail
                detail={({ close }) =>
                    selected === NEW ? (
                        <NewNodeInspector
                            nodes={nodes}
                            onCreated={(key) => {
                                setMade(key);
                                put(key.node);
                                select(key.node.id);
                                close();
                            }}
                        />
                    ) : (
                        current && (
                            <NodeInspector
                                key={current.id}
                                node={current}
                                nodes={nodes}
                                turnRotatable={
                                    keys?.find((k) => k.kind === 'turn')
                                        ?.rotatable
                                }
                                onChanged={put}
                                onKey={(key) => {
                                    setMade(key);
                                    put(key.node);
                                }}
                                onRemoved={(id) => {
                                    remove(id);
                                    select(null);
                                    close();
                                }}
                            />
                        )
                    )
                }
                detailLabel={current?.name ?? __('New node')}
                empty={<Explanation onCreate={create} />}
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
                            <div
                                className={cn('flex-1', 'min-w-48', 'relative')}
                            >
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
                                    aria-label={__('Search nodes')}
                                    className={cn('pl-8')}
                                    placeholder={__('Search by name…')}
                                    type="search"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                />
                            </div>
                            <ToggleGroup
                                aria-label={__p('call-node', 'Type')}
                                className={cn(
                                    'shrink-0',
                                    'text-xs',
                                    '*:whitespace-nowrap',
                                )}
                                type="single"
                                value={kind}
                                onValueChange={(v) => {
                                    if (v) setKind(v as 'all' | CallNodeKind);
                                }}
                            >
                                <ToggleGroupItem value="all">
                                    {__p('call-nodes-filter', 'All')}
                                </ToggleGroupItem>
                                <ToggleGroupItem value="sfu">
                                    SFU
                                </ToggleGroupItem>
                                <ToggleGroupItem value="turn">
                                    TURN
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
                                    '%d node',
                                    '%d nodes',
                                    shown.length,
                                    shown.length,
                                )}
                            </span>
                        </div>
                        <ScrollArea className={cn('flex-1', 'min-h-0')}>
                            <div
                                aria-activedescendant={
                                    current ? `node-${current.id}` : undefined
                                }
                                aria-label={__('Call nodes')}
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
                                {shown.map((node) => (
                                    <NodeRow
                                        key={node.id}
                                        node={node}
                                        search={search}
                                        selected={node.id === selected}
                                        onPick={() => {
                                            select(node.id);
                                            list.current?.focus();
                                            open();
                                        }}
                                    />
                                ))}
                                {!shown.length &&
                                    (nodes.length ? (
                                        <p
                                            className={cn(
                                                'p-6',
                                                'text-center',
                                                'text-muted-foreground',
                                                'text-sm',
                                            )}
                                        >
                                            {__('No nodes match.')}
                                        </p>
                                    ) : (
                                        <Explanation onCreate={create} />
                                    ))}
                            </div>
                        </ScrollArea>
                    </div>
                )}
                popup={popup}
                onPopupChange={setPopup}
            />
            {made && (
                <NodeKeyDialog
                    made={made}
                    node={nodes.find((n) => n.id === made.node.id)}
                    onClose={() => setMade(null)}
                />
            )}
        </div>
    );
};

/** What nodes are for, and what adding one doesn't do. */
function Explanation({ onCreate }: { onCreate: () => void }) {
    const { __ } = useI18N();
    return (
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
            data-slot="nodes-explanation"
        >
            <PhoneCall aria-hidden className={cn('size-5')} />
            <p className={cn('max-w-md')}>
                {__(
                    'Nodes are the servers that carry the calls: SFUs for the sound and video, TURN servers for the devices whose network blocks a direct connection.',
                )}
            </p>
            <p className={cn('max-w-md')}>
                {__(
                    'Adding one here gives it a key. It doesn’t start a server: you start it on its host, with that key.',
                )}
            </p>
            <Button size="sm" variant="outline" onClick={onCreate}>
                <Plus className={cn('size-4')} />
                {__('Add a node')}
            </Button>
        </div>
    );
}

/** A node in the list: its health and, with room, its load. */
function NodeRow({
    node,
    onPick,
    search,
    selected,
}: {
    node: CallnodesNodeOutput;
    onPick: () => void;
    search: string;
    selected: boolean;
}) {
    const { __, __n, __p } = useI18N();
    const sfu = node.kind === 'sfu';
    const Icon = sfu ? Radio : Waypoints;
    const load = sfu ? node.devices : node.relays;
    return (
        <div
            aria-selected={selected}
            className={cn(
                '@xl:grid-cols-[minmax(0,1fr)_minmax(0,9rem)_minmax(0,9rem)_minmax(0,7rem)]',
                'aria-selected:bg-accent',
                'aria-selected:border-foreground',
                'border-l-2',
                'border-transparent',
                'cursor-pointer',
                'gap-3',
                'grid',
                'grid-cols-[minmax(0,1fr)_auto]',
                'hover:bg-accent/60',
                'items-center',
                'px-4',
                'py-2',
                'text-sm',
            )}
            data-slot="node-row"
            id={`node-${node.id}`}
            role="option"
            onClick={onPick}
        >
            <span className={cn('flex', 'gap-2', 'items-center', 'min-w-0')}>
                <Icon
                    aria-hidden
                    className={cn(
                        'shrink-0',
                        'size-4',
                        'text-muted-foreground',
                    )}
                />
                <span className={cn('flex', 'flex-col', 'min-w-0')}>
                    <span
                        className={cn('font-medium', 'truncate')}
                        title={node.name}
                    >
                        <Highlight query={search} text={node.name} />
                    </span>
                    <span
                        className={cn(
                            'text-muted-foreground',
                            'text-xs',
                            'truncate',
                        )}
                    >
                        {[sfu ? 'SFU' : 'TURN', node.region]
                            .filter(Boolean)
                            .join(' · ')}
                    </span>
                </span>
                {node.embedded && (
                    <Badge className={cn('shrink-0')} variant="outline">
                        {__p('call-node', 'Embedded')}
                    </Badge>
                )}
            </span>
            <NodeBadges node={node} />
            <span
                className={cn(
                    '@xl:flex',
                    'flex-col',
                    'hidden',
                    'tabular-nums',
                    'text-xs',
                )}
            >
                <span>
                    {load === null
                        ? NONE
                        : sfu
                          ? // @gettext: devices in calls, over the capacity
                            __('%1$d / %2$d devices', load, node.capacity)
                          : // @gettext: open relays, over the capacity
                            __('%1$d / %2$d relays', load, node.capacity)}
                </span>
                {node.calls !== null && (
                    <span className={cn('text-muted-foreground')}>
                        {__n('%d call', '%d calls', node.calls, node.calls)}
                    </span>
                )}
            </span>
            <span
                className={cn(
                    '@xl:flex',
                    'flex-col',
                    'hidden',
                    'min-w-0',
                    'text-muted-foreground',
                    'text-xs',
                )}
            >
                <span className={cn('truncate')} title={node.version ?? ''}>
                    {node.version ?? NONE}
                </span>
                {node.last_seen_at && (
                    <span className={cn('truncate')}>
                        <RelativeTime
                            at={node.last_seen_at}
                            focusable={false}
                        />
                    </span>
                )}
            </span>
        </div>
    );
}

export default CallNodes;
