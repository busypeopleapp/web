import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';

import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import { StoragesCodeView } from '@busypeople/app/pages/admin/storages/code-view';
import { StorageInspector } from '@busypeople/app/pages/admin/storages/inspector';
import {
    isStorageType,
    type StorageType,
} from '@busypeople/app/pages/admin/storages/schema';
import { formatBytes } from '@busypeople/lib/numbers/format';
import type { StoragesStorageOutput } from '@busypeople/server/client/api';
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
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import {
    Cloud,
    Container,
    FileCode,
    List,
    Database,
    HardDrive,
    Plus,
    Search,
    Server,
    Star,
} from 'lucide-react';

/** The `id` of a storage being created. */
const NEW = 'new';

type Storage = StoragesStorageOutput;

const TYPE_ICONS = {
    azblob: Container,
    local: HardDrive,
    s3: Cloud,
} as const;

const TypeIcon = ({ type }: { type: string }) => {
    const Icon = isStorageType(type) ? TYPE_ICONS[type] : Server;
    return (
        <Icon
            aria-hidden
            className={cn('shrink-0', 'size-4', 'text-muted-foreground')}
        />
    );
};

/**
 * The storages as a list (name and default, then type and usage when
 * there's room), and the one picked, or a new one, in an inspector beside
 * it: in a popup when there's no room. `?id=` is the one open, `new` for a
 * new one.
 */
const Storages = () => {
    const { __, __n, __p } = useI18N();
    const { storages: api } = useAPI();
    const [params, setParams] = useSearchParams();
    const selected = params.get('id');
    const code = params.get('view') === 'code';
    // Read again after the code view applies changes.
    const [round, setRound] = useState(0);
    const [search, setSearch] = useState('');
    // The type shown, or all.
    const [typeFilter, setTypeFilter] = useState<'all' | StorageType>('all');
    // Opened from a link to one (or to a new one): shown, even narrow.
    const [popup, setPopup] = useState(() => !!params.get('id'));
    const list = useRef<HTMLDivElement>(null);

    const { data, error, loading } = useAPIQuery(
        () => api.storagesGet(),
        [api, /* effect dep */ round],
        '@busypeople/app/pages/admin/storages:storages',
    );
    // Changed here: updated at once, without reading them all again.
    const [storages, setStorages] = useState<null | Storage[]>(null);
    useEffect(() => {
        if (!loading && data) setStorages(data.list as Storage[]);
    }, [data, loading]);

    const select = (id: null | string) =>
        setParams(
            (p) => {
                if (id) p.set('id', id);
                else p.delete('id');
                return p;
            },
            { replace: true },
        );
    // In the list: a new one open.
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
    const keyParam = selected ? `id=${encodeURIComponent(selected)}` : '';

    useCompactPage({
        actions: [{ icon: Plus, label: __('Create'), onClick: create }],
        description: __('Where the files of the workspaces are kept.'),
        title: __('Storages'),
        views: [
            {
                active: !code,
                href: `/instance/storages${keyParam ? `?${keyParam}` : ''}`,
                icon: List,
                label: __p('storages-view', 'List'),
            },
            {
                active: code,
                href: `/instance/storages?view=code${keyParam ? `&${keyParam}` : ''}`,
                icon: FileCode,
                label: __p('storages-view', 'Code'),
            },
        ],
    });

    // The default first, then by name.
    const shown = useMemo(() => {
        const words = search.trim().toLowerCase();
        return (storages ?? [])
            .filter((s) => !words || s.name.toLowerCase().includes(words))
            .filter((s) => typeFilter === 'all' || s.type === typeFilter)
            .sort(
                (a, b) =>
                    Number(b.is_default) - Number(a.is_default) ||
                    a.name.localeCompare(b.name),
            );
    }, [search, storages, typeFilter]);
    const current = storages?.find((s) => s.id === selected);

    // The selection stays in view when moved with the keyboard.
    useEffect(() => {
        list.current
            ?.querySelector('[aria-selected="true"]')
            ?.scrollIntoView({ block: 'nearest' });
    }, [/* effect dep */ selected]);
    const move = (step: number) => {
        if (!shown.length) return;
        const index = shown.findIndex((s) => s.id === selected);
        const next =
            index < 0
                ? 0
                : Math.max(0, Math.min(shown.length - 1, index + step));
        select(shown[next].id);
    };

    if (error && !storages) {
        return (
            <Alert variant="destructive">
                <AlertTitle>{__('Error')}</AlertTitle>
                <AlertDescription>
                    {__('Failed to load storages.')}
                </AlertDescription>
            </Alert>
        );
    }
    if (!storages) {
        return <Skeleton className={cn('h-96', 'rounded-xl')} />;
    }

    const saved = (storage: Storage) => {
        setStorages((all) =>
            all?.some((s) => s.id === storage.id)
                ? all.map((s) => (s.id === storage.id ? storage : s))
                : [...(all ?? []), storage],
        );
        select(storage.id);
    };
    const deleted = (id: string) => {
        setStorages((all) => all?.filter((s) => s.id !== id) ?? null);
        select(null);
    };
    const madeDefault = (id: string) =>
        setStorages(
            (all) =>
                all?.map((s) => ({ ...s, is_default: s.id === id })) ?? null,
        );

    if (code) {
        return (
            <StoragesCodeView
                storages={storages}
                onApplied={() => setRound((r) => r + 1)}
            />
        );
    }

    return (
        <MasterDetail
            detail={({ close }) =>
                selected === NEW ? (
                    <StorageInspector
                        key={NEW}
                        storage={null}
                        onDefault={madeDefault}
                        onDeleted={deleted}
                        onSaved={(storage) => {
                            saved(storage);
                            close();
                        }}
                    />
                ) : (
                    current && (
                        <StorageInspector
                            highlight={search}
                            key={`${current.id}|${current.updated_at}`}
                            storage={current}
                            onDefault={madeDefault}
                            onDeleted={(id) => {
                                deleted(id);
                                close();
                            }}
                            onSaved={(storage) => {
                                saved(storage);
                                close();
                            }}
                        />
                    )
                )
            }
            detailLabel={current?.name ?? __('New storage')}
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
                    <Database className={cn('size-5')} />
                    {__('Pick a storage to change it, or create one.')}
                    <Button size="sm" variant="outline" onClick={create}>
                        <Plus className={cn('size-4')} />
                        {__('New storage')}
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
                                aria-label={__('Search storages')}
                                className={cn('pl-8')}
                                placeholder={__('Search by name…')}
                                type="search"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                        </div>
                        <ToggleGroup
                            aria-label={__p('storages-filter', 'Type')}
                            className={cn(
                                'shrink-0',
                                'text-xs',
                                '*:whitespace-nowrap',
                            )}
                            type="single"
                            value={typeFilter}
                            onValueChange={(v) => {
                                if (v) setTypeFilter(v as 'all' | StorageType);
                            }}
                        >
                            <ToggleGroupItem value="all">
                                {__p('storages-filter', 'All')}
                            </ToggleGroupItem>
                            <ToggleGroupItem value="local">
                                {__p('storages-filter', 'Local')}
                            </ToggleGroupItem>
                            <ToggleGroupItem value="s3">S3</ToggleGroupItem>
                            <ToggleGroupItem value="azblob">
                                {__('Azure Blob')}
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
                                '%d storage',
                                '%d storages',
                                shown.length,
                                shown.length,
                            )}
                        </span>
                    </div>
                    <ScrollArea className={cn('flex-1', 'min-h-0')}>
                        <div
                            aria-activedescendant={
                                current ? `storage-${current.id}` : undefined
                            }
                            aria-label={__('Storages')}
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
                            {shown.map((s) => (
                                <div
                                    aria-selected={s.id === selected}
                                    className={cn(
                                        '@md:grid-cols-[minmax(0,1fr)_minmax(0,8rem)_minmax(0,7rem)]',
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
                                    data-slot="storage-row"
                                    id={`storage-${s.id}`}
                                    key={s.id}
                                    role="option"
                                    onClick={() => {
                                        select(s.id);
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
                                        <TypeIcon type={s.type} />
                                        <span
                                            className={cn(
                                                'font-medium',
                                                'truncate',
                                            )}
                                            title={s.name}
                                        >
                                            <Highlight
                                                query={search}
                                                text={s.name}
                                            />
                                        </span>
                                        {s.is_default && (
                                            <Badge className={cn('shrink-0')}>
                                                <Star
                                                    className={cn('size-3')}
                                                />
                                                {__p('storage', 'Default')}
                                            </Badge>
                                        )}
                                    </span>
                                    {/* Room enough: its type and usage too. */}
                                    <span
                                        className={cn(
                                            '@md:block',
                                            'hidden',
                                            'text-muted-foreground',
                                            'text-xs',
                                            'truncate',
                                        )}
                                    >
                                        {s.type === 'local'
                                            ? __('Local filesystem')
                                            : s.type === 's3'
                                              ? 'S3'
                                              : s.type === 'azblob'
                                                ? __('Azure Blob')
                                                : s.type}
                                    </span>
                                    <span
                                        className={cn(
                                            '@md:block',
                                            'font-mono',
                                            'hidden',
                                            'tabular-nums',
                                            'text-right',
                                            'text-xs',
                                        )}
                                    >
                                        {formatBytes(s.used_bytes)}
                                    </span>
                                </div>
                            ))}
                            {!shown.length && (
                                <p
                                    className={cn(
                                        'p-6',
                                        'text-center',
                                        'text-muted-foreground',
                                        'text-sm',
                                    )}
                                >
                                    {storages.length
                                        ? __('No storages match.')
                                        : __(
                                              'No storages yet. Create one so that workspaces can keep files.',
                                          )}
                                </p>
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

export default Storages;
