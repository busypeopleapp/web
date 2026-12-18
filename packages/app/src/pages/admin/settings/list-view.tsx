import { useEffect, useMemo, useRef, useState } from 'react';

import {
    type Setting,
    useSettingDisplay,
} from '@busypeople/app/pages/admin/settings/display';
import { SettingInspector } from '@busypeople/app/pages/admin/settings/inspector';
import { Checkbox } from '@busypeople/ui/components/checkbox';
import { Highlight } from '@busypeople/ui/components/highlight';
import { Input } from '@busypeople/ui/components/input';
import { Label } from '@busypeople/ui/components/label';
import { MasterDetail } from '@busypeople/ui/components/master-detail';
import { ScrollArea } from '@busypeople/ui/components/scroll-area';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { MousePointerClick, Search } from 'lucide-react';

interface IListViewProps {
    categories: { key: string; title: string }[];
    onSaved: (setting: Setting) => void;
    onSelect: (key: string) => void;
    selected: null | string;
    settings: Setting[];
}

/**
 * The settings as a compact list by category (title and value), and the
 * selected one in an inspector beside it. ↑ and ↓ move the selection.
 */
export function SettingsListView({
    categories,
    onSaved,
    onSelect,
    selected,
    settings,
}: IListViewProps) {
    const { __, __n } = useI18N();
    const display = useSettingDisplay();
    const [search, setSearch] = useState('');
    const [modifiedOnly, setModifiedOnly] = useState(false);
    const list = useRef<HTMLDivElement>(null);

    // By category, in the categories' order; then by title.
    const groups = useMemo(() => {
        const words = search.trim().toLowerCase();
        const shown = settings.filter(
            (s) =>
                (!modifiedOnly || !!s.last_edited) &&
                (!words ||
                    [s.title, s.key, s.description ?? ''].some((t) =>
                        t.toLowerCase().includes(words),
                    )),
        );
        const order = [
            ...categories,
            ...[...new Set(settings.map((s) => s.category))]
                .filter((c) => !categories.some((k) => k.key === c))
                .map((c) => ({ key: c, title: c })),
        ];
        return order
            .map((category) => ({
                category,
                items: shown
                    .filter((s) => s.category === category.key)
                    .sort((a, b) => a.title.localeCompare(b.title)),
            }))
            .filter((g) => g.items.length > 0);
    }, [categories, modifiedOnly, search, settings]);
    const flat = groups.flatMap((g) => g.items);
    const current = settings.find((s) => s.key === selected);

    // The selection stays in view when moved with the keyboard.
    useEffect(() => {
        list.current
            ?.querySelector('[aria-selected="true"]')
            ?.scrollIntoView({ block: 'nearest' });
    }, [/* effect dep */ selected]);

    const move = (step: number) => {
        if (!flat.length) return;
        const index = flat.findIndex((s) => s.key === selected);
        const next =
            index < 0
                ? 0
                : Math.max(0, Math.min(flat.length - 1, index + step));
        onSelect(flat[next].key);
    };

    return (
        <MasterDetail
            detail={({ close }) =>
                current && (
                    <SettingInspector
                        category={
                            categories.find((c) => c.key === current.category)
                                ?.title
                        }
                        highlight={search}
                        key={`${current.key}|${current.last_edited ?? ''}`}
                        setting={current}
                        onSaved={(setting) => {
                            onSaved(setting);
                            close();
                        }}
                    />
                )
            }
            detailLabel={current?.title ?? __('Settings')}
            empty={
                <div
                    className={cn(
                        'flex',
                        'flex-col',
                        'gap-2',
                        'h-full',
                        'items-center',
                        'justify-center',
                        'min-h-48',
                        'p-6',
                        'text-center',
                        'text-muted-foreground',
                        'text-sm',
                    )}
                >
                    <MousePointerClick className={cn('size-5')} />
                    {__('Pick a setting to see and change it.')}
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
                                aria-label={__('Search settings')}
                                className={cn('pl-8')}
                                placeholder={__(
                                    'Search by name, key or description…',
                                )}
                                type="search"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                        </div>
                        <Label
                            className={cn(
                                'cursor-pointer',
                                'font-normal',
                                'text-sm',
                            )}
                        >
                            <Checkbox
                                checked={modifiedOnly}
                                onCheckedChange={(v) =>
                                    setModifiedOnly(v === true)
                                }
                            />
                            {__('Modified only')}
                        </Label>
                        <span
                            className={cn(
                                'ml-auto',
                                'tabular-nums',
                                'text-muted-foreground',
                                'text-xs',
                            )}
                        >
                            {__n(
                                '%d setting',
                                '%d settings',
                                flat.length,
                                flat.length,
                            )}
                        </span>
                    </div>
                    <ScrollArea className={cn('flex-1', 'min-h-0')}>
                        <div
                            aria-activedescendant={
                                selected ? `setting-${selected}` : undefined
                            }
                            aria-label={__('Settings')}
                            className={cn('outline-none', 'pb-2')}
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
                            {groups.map(({ category, items }) => (
                                <div
                                    aria-label={category.title}
                                    key={category.key}
                                    role="group"
                                >
                                    <div
                                        className={cn(
                                            'font-mono',
                                            'pb-1',
                                            'pt-3',
                                            'px-4',
                                            'text-[10.5px]',
                                            'text-muted-foreground',
                                            'tracking-widest',
                                            'uppercase',
                                        )}
                                    >
                                        {category.title}
                                    </div>
                                    {items.map((s) => {
                                        const shown = display(s);
                                        const active = s.key === selected;
                                        return (
                                            <div
                                                aria-selected={active}
                                                className={cn(
                                                    '@4xl:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_minmax(0,10rem)_0.5rem]',
                                                    '@md:grid-cols-[minmax(0,1fr)_minmax(0,12rem)_0.5rem]',
                                                    'aria-selected:bg-accent',
                                                    'aria-selected:border-foreground',
                                                    'border-l-2',
                                                    'border-transparent',
                                                    'cursor-pointer',
                                                    'gap-3',
                                                    'grid',
                                                    'grid-cols-[minmax(0,1fr)_0.5rem]',
                                                    'hover:bg-accent/60',
                                                    'items-center',
                                                    'px-4',
                                                    'py-1.5',
                                                    'text-sm',
                                                )}
                                                data-slot="setting-row"
                                                id={`setting-${s.key}`}
                                                key={s.key}
                                                role="option"
                                                onClick={() => {
                                                    onSelect(s.key);
                                                    list.current?.focus();
                                                    open();
                                                }}
                                            >
                                                <span
                                                    className={cn(
                                                        'font-medium',
                                                        'truncate',
                                                    )}
                                                    title={s.title}
                                                >
                                                    <Highlight
                                                        query={search}
                                                        text={s.title}
                                                    />
                                                </span>
                                                <span
                                                    className={cn(
                                                        '@4xl:block',
                                                        'hidden',
                                                        'text-muted-foreground',
                                                        'truncate',
                                                    )}
                                                    title={s.description}
                                                >
                                                    <Highlight
                                                        query={search}
                                                        text={
                                                            s.description ?? ''
                                                        }
                                                    />
                                                </span>
                                                <span
                                                    className={cn(
                                                        '@md:block',
                                                        'font-mono',
                                                        'hidden',
                                                        'text-right',
                                                        'text-xs',
                                                        'truncate',

                                                        shown === null &&
                                                            'italic',
                                                        shown === null
                                                            ? 'text-muted-foreground/70'
                                                            : !s.last_edited &&
                                                                  'text-muted-foreground',
                                                    )}
                                                    title={shown ?? undefined}
                                                >
                                                    {shown ?? __('Empty')}
                                                </span>
                                                <span
                                                    aria-label={
                                                        s.last_edited
                                                            ? __('Modified')
                                                            : undefined
                                                    }
                                                    className={cn(
                                                        'rounded-full',
                                                        'size-1.5',

                                                        s.last_edited &&
                                                            'bg-primary',
                                                    )}
                                                />
                                            </div>
                                        );
                                    })}
                                </div>
                            ))}
                            {!groups.length && (
                                <p
                                    className={cn(
                                        'p-6',
                                        'text-center',
                                        'text-muted-foreground',
                                        'text-sm',
                                    )}
                                >
                                    {__('No settings match.')}
                                </p>
                            )}
                        </div>
                    </ScrollArea>
                </div>
            )}
        />
    );
}
