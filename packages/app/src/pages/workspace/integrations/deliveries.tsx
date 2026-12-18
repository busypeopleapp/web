import { useState } from 'react';

import { When } from '@busypeople/app/pages/workspace/integrations/parts';
import type { IntegrationsDeliveryOutput } from '@busypeople/server/client/api';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Badge } from '@busypeople/ui/components/badge';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import {
    ToggleGroup,
    ToggleGroupItem,
} from '@busypeople/ui/components/toggle-group';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQueryPaginated from '@busypeople/ui/hooks/api/use-query-paginated';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

/** Deliveries read per page. */
const PAGE_SIZE = 50;

type Delivery = IntegrationsDeliveryOutput;
type Filter = 'all' | Delivery['state'];

/** A delivery's state, as a badge. */
function StateBadge({ state }: { state: Delivery['state'] }) {
    const { __p } = useI18N();
    if (state === 'delivered') {
        return (
            <Badge variant="secondary">
                {__p('delivery-state', 'Delivered')}
            </Badge>
        );
    }
    if (state === 'dropped') {
        return (
            <Badge variant="destructive">
                {__p('delivery-state', 'Dropped')}
            </Badge>
        );
    }
    return <Badge variant="outline">{__p('delivery-state', 'Pending')}</Badge>;
}

/** Why a delivery was dropped. */
function DroppedReason({ reason }: { reason: Delivery['dropped_reason'] }) {
    const { __ } = useI18N();
    switch (reason) {
        case 'backlog':
            return <>{__('Too many waiting: the oldest were dropped.')}</>;
        case 'expired':
            return <>{__('Not taken in 24 hours.')}</>;
        case 'removed':
            return <>{__('The integration was removed.')}</>;
        case 'no_webhook':
            return <>{__('It has no webhook anymore.')}</>;
        default:
            return null;
    }
}

/**
 * The events sent to an integration's webhook, newest first, read page by
 * page: how each went, its attempts and its last answer. Filtered by
 * state among those read.
 */
export function IntegrationDeliveries({
    integrationId,
}: {
    integrationId: string;
}) {
    const { __, __p } = useI18N();
    const { integrations: api } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id ?? '';
    const [filter, setFilter] = useState<Filter>('all');
    const { done, error, items, loading, sentinelRef } = useAPIQueryPaginated(
        (range) =>
            api.integrationsIdDeliveriesGet(workspaceId, integrationId, range),
        PAGE_SIZE,
        [api, integrationId, workspaceId],
        '@busypeople/app/pages/workspace/integrations/deliveries',
    );
    const shown = items.filter((d) => filter === 'all' || d.state === filter);

    return (
        <div className={cn('flex', 'flex-col', 'gap-3')}>
            <ToggleGroup
                aria-label={__p('deliveries-filter', 'State')}
                className={cn('self-start', 'text-xs')}
                type="single"
                value={filter}
                onValueChange={(v) => {
                    if (v) setFilter(v as Filter);
                }}
            >
                <ToggleGroupItem value="all">
                    {__p('deliveries-filter', 'All')}
                </ToggleGroupItem>
                <ToggleGroupItem value="pending">
                    {__p('deliveries-filter', 'Pending')}
                </ToggleGroupItem>
                <ToggleGroupItem value="delivered">
                    {__p('deliveries-filter', 'Delivered')}
                </ToggleGroupItem>
                <ToggleGroupItem value="dropped">
                    {__p('deliveries-filter', 'Dropped')}
                </ToggleGroupItem>
            </ToggleGroup>
            <div className={cn('border', 'overflow-x-auto', 'rounded-md')}>
                <table
                    className={cn('text-sm', 'w-full')}
                    data-slot="integration-deliveries"
                >
                    <thead
                        className={cn('bg-muted/50', 'text-left', 'text-xs')}
                    >
                        <tr>
                            <th className={cn('font-medium', 'px-3', 'py-2')}>
                                {__('Event')}
                            </th>
                            <th className={cn('font-medium', 'px-3', 'py-2')}>
                                {__p('delivery', 'State')}
                            </th>
                            <th
                                className={cn(
                                    'font-medium',
                                    'px-3',
                                    'py-2',
                                    'text-right',
                                )}
                            >
                                {__('Attempts')}
                            </th>
                            <th className={cn('font-medium', 'px-3', 'py-2')}>
                                {__('Last answer')}
                            </th>
                            <th className={cn('font-medium', 'px-3', 'py-2')}>
                                {__('Created')}
                            </th>
                            <th className={cn('font-medium', 'px-3', 'py-2')}>
                                {__('Delivered or next attempt')}
                            </th>
                        </tr>
                    </thead>
                    <tbody className={cn('divide-y')}>
                        {shown.map((d) => (
                            <tr data-state={d.state} key={d.event}>
                                <td className={cn('px-3', 'py-2')}>
                                    <code
                                        className={cn('font-mono', 'text-xs')}
                                    >
                                        {d.type}
                                    </code>
                                    <div
                                        className={cn(
                                            'font-mono',
                                            'text-[0.625rem]',
                                            'text-muted-foreground',
                                        )}
                                    >
                                        {d.event}
                                    </div>
                                </td>
                                <td className={cn('px-3', 'py-2')}>
                                    <StateBadge state={d.state} />
                                </td>
                                <td
                                    className={cn(
                                        'px-3',
                                        'py-2',
                                        'tabular-nums',
                                        'text-right',
                                    )}
                                >
                                    {d.attempts}
                                </td>
                                <td className={cn('px-3', 'py-2', 'text-xs')}>
                                    {d.last_status !== null && (
                                        <span
                                            className={cn(
                                                'font-mono',
                                                d.last_status >= 400 &&
                                                    'text-destructive',
                                            )}
                                        >
                                            {d.last_status}{' '}
                                        </span>
                                    )}
                                    {d.last_error && (
                                        <span
                                            className={cn(
                                                'text-muted-foreground',
                                            )}
                                            lang="en"
                                        >
                                            {d.last_error}
                                        </span>
                                    )}
                                    {d.state === 'dropped' && (
                                        <div
                                            className={cn(
                                                'text-muted-foreground',
                                            )}
                                        >
                                            <DroppedReason
                                                reason={d.dropped_reason}
                                            />
                                        </div>
                                    )}
                                    {d.last_status === null &&
                                        !d.last_error &&
                                        d.state !== 'dropped' &&
                                        '—'}
                                </td>
                                <td className={cn('px-3', 'py-2', 'text-xs')}>
                                    <When at={d.created_at} />
                                </td>
                                <td className={cn('px-3', 'py-2', 'text-xs')}>
                                    <When
                                        at={
                                            d.state === 'delivered'
                                                ? d.delivered_at
                                                : d.state === 'pending'
                                                  ? d.next_attempt_at
                                                  : d.last_attempt_at
                                        }
                                    />
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                {!loading && !error && shown.length === 0 && (
                    <p
                        className={cn(
                            'p-6',
                            'text-center',
                            'text-muted-foreground',
                            'text-sm',
                        )}
                    >
                        {items.length
                            ? __('No deliveries match.')
                            : __('No deliveries yet.')}
                    </p>
                )}
                {loading && <Skeleton className={cn('h-8', 'm-2')} />}
                {!done && (
                    <div aria-hidden className={cn('h-1')} ref={sentinelRef} />
                )}
            </div>
            {error && (
                <Alert variant="destructive">
                    <AlertDescription>
                        {__('The deliveries couldn’t be loaded.')}
                    </AlertDescription>
                </Alert>
            )}
        </div>
    );
}
