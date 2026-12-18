import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';

import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import { ManagedBadge } from '@busypeople/app/pages/admin/managed';
import { PlanInspector } from '@busypeople/app/pages/admin/plans/inspector';
import {
    PlansGetOrderEnum,
    type PlansPlanOutput,
} from '@busypeople/server/client/api';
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
import useAPIQueryAll from '@busypeople/ui/hooks/api/use-query-all';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { CreditCard, Plus, Search } from 'lucide-react';

/** The `id` of a plan being created. */
const NEW = 'new';

type Plan = PlansPlanOutput;

/**
 * The plans as a list (name, then its limits when there's room), and the
 * one picked, or a new one, in an inspector beside it: in a popup when
 * there's no room. `?id=` is the one open, `new` for a new one.
 */
const Plans = () => {
    const { __, __n, locale } = useI18N();
    const { plans: api } = useAPI();
    const [params, setParams] = useSearchParams();
    const selected = params.get('id');
    const [search, setSearch] = useState('');
    // Opened from a link to one (or to a new one): shown, even narrow.
    const [popup, setPopup] = useState(() => !!params.get('id'));
    const list = useRef<HTMLDivElement>(null);

    const { error, items, loading } = useAPIQueryAll(
        (range) => api.plansGet(range, undefined, PlansGetOrderEnum.Name),
        [api],
        '@busypeople/app/pages/admin/plans:plans',
    );
    // What a plan can include and cap, as the server lists them.
    const { data: featuresData } = useAPIQuery(
        () => api.plansFeaturesGet(),
        [api],
        '@busypeople/app/pages/admin/plans:features',
    );
    const { data: limitsData } = useAPIQuery(
        () => api.plansLimitsGet(),
        [api],
        '@busypeople/app/pages/admin/plans:limits',
    );
    const features = featuresData?.list ?? [];
    const limits = limitsData?.list ?? [];
    // Changed here: updated at once, without reading them all again.
    const [plans, setPlans] = useState<Plan[] | null>(null);
    useEffect(() => {
        if (!loading && !error) setPlans(items as Plan[]);
    }, [error, items, loading]);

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
        actions: [{ icon: Plus, label: __('Create'), onClick: create }],
        description: __(
            'Offers with usage limits, assigned to workspaces when this server sells them.',
        ),
        title: __('Plans'),
    });

    const shown = useMemo(() => {
        const words = search.trim().toLowerCase();
        return (plans ?? [])
            .filter(
                (p) =>
                    !words ||
                    [p.name, p.description ?? ''].some((t) =>
                        t.toLowerCase().includes(words),
                    ),
            )
            .sort((a, b) => a.name.localeCompare(b.name));
    }, [plans, search]);
    const current = plans?.find((p) => p.id === selected);

    // The selection stays in view when moved with the keyboard.
    useEffect(() => {
        list.current
            ?.querySelector('[aria-selected="true"]')
            ?.scrollIntoView({ block: 'nearest' });
    }, [/* effect dep */ selected]);
    const move = (step: number) => {
        if (!shown.length) return;
        const index = shown.findIndex((p) => p.id === selected);
        const next =
            index < 0
                ? 0
                : Math.max(0, Math.min(shown.length - 1, index + step));
        select(shown[next].id);
    };

    const count = (n: number) => n.toLocaleString(locale.luxonCode);
    if (error && !plans) {
        return (
            <Alert variant="destructive">
                <AlertTitle>{__('Error')}</AlertTitle>
                <AlertDescription>
                    {__('An error occurred while loading plans.')}
                </AlertDescription>
            </Alert>
        );
    }
    if (!plans) {
        return <Skeleton className={cn('h-96', 'rounded-xl')} />;
    }

    const saved = (plan: Plan) => {
        setPlans((all) =>
            all?.some((p) => p.id === plan.id)
                ? all.map((p) => (p.id === plan.id ? plan : p))
                : [...(all ?? []), plan],
        );
        select(plan.id);
    };
    // Read again in place: the inspector stays open.
    const changed = (plan: Plan) =>
        setPlans(
            (all) => all?.map((p) => (p.id === plan.id ? plan : p)) ?? null,
        );
    const deleted = (id: string) => {
        setPlans((all) => all?.filter((p) => p.id !== id) ?? null);
        select(null);
    };

    return (
        <MasterDetail
            detail={({ close }) =>
                selected === NEW ? (
                    <PlanInspector
                        features={features}
                        key={NEW}
                        limits={limits}
                        plan={null}
                        onChanged={changed}
                        onDeleted={deleted}
                        onSaved={(plan) => {
                            saved(plan);
                            close();
                        }}
                    />
                ) : (
                    current && (
                        <PlanInspector
                            features={features}
                            highlight={search}
                            key={`${current.id}|${current.updated_at}|${current.managed}`}
                            limits={limits}
                            plan={current}
                            onChanged={changed}
                            onDeleted={(id) => {
                                deleted(id);
                                close();
                            }}
                            onSaved={(plan) => {
                                saved(plan);
                                close();
                            }}
                        />
                    )
                )
            }
            detailLabel={current?.name ?? __('New plan')}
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
                    <CreditCard className={cn('size-5')} />
                    {__('Pick a plan to change it, or create one.')}
                    <Button size="sm" variant="outline" onClick={create}>
                        <Plus className={cn('size-4')} />
                        {__('New plan')}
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
                                aria-label={__('Search plans')}
                                className={cn('pl-8')}
                                placeholder={__(
                                    'Search by name or description…',
                                )}
                                type="search"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                        </div>
                        <span
                            className={cn(
                                'ml-auto',
                                'tabular-nums',
                                'text-muted-foreground',
                                'text-xs',
                            )}
                        >
                            {__n(
                                '%d plan',
                                '%d plans',
                                shown.length,
                                shown.length,
                            )}
                        </span>
                    </div>
                    <ScrollArea className={cn('flex-1', 'min-h-0')}>
                        <div
                            aria-activedescendant={
                                current ? `plan-${current.id}` : undefined
                            }
                            aria-label={__('Plans')}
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
                            {shown.map((p) => {
                                return (
                                    <div
                                        aria-selected={p.id === selected}
                                        className={cn(
                                            '@md:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]',
                                            '@xl:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_minmax(0,8rem)]',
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
                                        data-slot="plan-row"
                                        id={`plan-${p.id}`}
                                        key={p.id}
                                        role="option"
                                        onClick={() => {
                                            select(p.id);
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
                                                )}
                                                title={p.name}
                                            >
                                                <Highlight
                                                    query={search}
                                                    text={p.name}
                                                />
                                            </span>
                                            {p.managed && <ManagedBadge />}
                                        </span>
                                        {/* Room enough: its description, then
                                            how many workspaces are on it. */}
                                        <span
                                            className={cn(
                                                '@md:block',
                                                'hidden',
                                                'text-muted-foreground',
                                                'text-xs',
                                                'truncate',
                                            )}
                                            title={p.description ?? undefined}
                                        >
                                            <Highlight
                                                query={search}
                                                text={p.description ?? ''}
                                            />
                                        </span>
                                        <span
                                            className={cn(
                                                '@xl:block',
                                                'hidden',
                                                'tabular-nums',
                                                'text-muted-foreground',
                                                'text-right',
                                                'text-xs',
                                            )}
                                        >
                                            {__n(
                                                '%s workspace',
                                                '%s workspaces',
                                                p.workspaces,
                                                count(p.workspaces),
                                            )}
                                        </span>
                                    </div>
                                );
                            })}
                            {!shown.length && (
                                <p
                                    className={cn(
                                        'p-6',
                                        'text-center',
                                        'text-muted-foreground',
                                        'text-sm',
                                    )}
                                >
                                    {plans.length
                                        ? __('No plans match.')
                                        : __(
                                              'No plans yet. They only matter when this server sells workspaces: without a plan, a workspace has every feature and no limits.',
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

export default Plans;
