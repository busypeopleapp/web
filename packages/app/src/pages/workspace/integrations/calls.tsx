import { When } from '@busypeople/app/pages/workspace/integrations/parts';
import type { IntegrationsCallOutput } from '@busypeople/server/client/api';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Badge } from '@busypeople/ui/components/badge';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQueryPaginated from '@busypeople/ui/hooks/api/use-query-paginated';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

/** Calls read per page. */
const PAGE_SIZE = 50;

type Call = IntegrationsCallOutput;

/** How a call went, as a colored badge. */
function OutcomeBadge({ outcome }: { outcome: Call['outcome'] }) {
    const { __p } = useI18N();
    const shown = {
        client_error: {
            className: cn(
                'bg-amber-500/15',
                'dark:text-amber-300',
                'text-amber-700',
            ),
            label: __p('integration-call', 'Refused'),
        },
        denied: {
            className: cn('bg-red-500/15', 'dark:text-red-300', 'text-red-700'),
            label: __p('integration-call', 'Denied'),
        },
        ok: {
            className: cn(
                'bg-emerald-500/15',
                'dark:text-emerald-300',
                'text-emerald-700',
            ),
            label: __p('integration-call', 'OK'),
        },
        rate_limited: {
            className: cn(
                'bg-orange-500/15',
                'dark:text-orange-300',
                'text-orange-700',
            ),
            label: __p('integration-call', 'Too many calls'),
        },
        server_error: {
            className: cn('bg-red-500/15', 'dark:text-red-300', 'text-red-700'),
            label: __p('integration-call', 'Failed'),
        },
    }[outcome] ?? {
        className: cn('bg-muted', 'text-muted-foreground'),
        label: outcome,
    };
    return (
        <Badge
            className={cn('border-transparent', shown.className)}
            data-outcome={outcome}
            variant="outline"
        >
            {shown.label}
        </Badge>
    );
}

/**
 * The API calls an integration made, newest first, read page by page: the
 * route, the scope it needed, how it went and how long it took. Past its
 * rate limit, only the first refused call of each minute is kept.
 */
export function IntegrationCalls({ integrationId }: { integrationId: string }) {
    const { __ } = useI18N();
    const { integrations: api } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id ?? '';
    const { done, error, items, loading, sentinelRef } = useAPIQueryPaginated(
        (range) =>
            api.integrationsIdCallsGet(workspaceId, integrationId, range),
        PAGE_SIZE,
        [api, integrationId, workspaceId],
        '@busypeople/app/pages/workspace/integrations/calls',
    );

    return (
        <div className={cn('flex', 'flex-col', 'gap-3')}>
            <div className={cn('border', 'overflow-x-auto', 'rounded-md')}>
                <table
                    className={cn('text-sm', 'w-full')}
                    data-slot="integration-calls"
                >
                    <thead
                        className={cn('bg-muted/50', 'text-left', 'text-xs')}
                    >
                        <tr>
                            <th className={cn('font-medium', 'px-3', 'py-2')}>
                                {__('When')}
                            </th>
                            <th className={cn('font-medium', 'px-3', 'py-2')}>
                                {__('Route')}
                            </th>
                            <th className={cn('font-medium', 'px-3', 'py-2')}>
                                {__('Scope')}
                            </th>
                            <th className={cn('font-medium', 'px-3', 'py-2')}>
                                {__('Outcome')}
                            </th>
                            <th
                                className={cn(
                                    'font-medium',
                                    'px-3',
                                    'py-2',
                                    'text-right',
                                )}
                            >
                                {__('Duration')}
                            </th>
                        </tr>
                    </thead>
                    <tbody className={cn('divide-y')}>
                        {items.map((c) => (
                            <tr data-outcome={c.outcome} key={c.id}>
                                <td
                                    className={cn(
                                        'px-3',
                                        'py-2',
                                        'text-xs',
                                        'whitespace-nowrap',
                                    )}
                                >
                                    <When at={c.created_at} />
                                </td>
                                <td className={cn('px-3', 'py-2')}>
                                    <code
                                        className={cn('font-mono', 'text-xs')}
                                    >
                                        <span className={cn('font-semibold')}>
                                            {c.method}
                                        </span>{' '}
                                        {c.route}
                                    </code>
                                    {c.target && (
                                        <div
                                            className={cn(
                                                'font-mono',
                                                'text-[0.625rem]',
                                                'text-muted-foreground',
                                            )}
                                        >
                                            {c.target.type} {c.target.id}
                                        </div>
                                    )}
                                </td>
                                <td className={cn('px-3', 'py-2')}>
                                    {c.scope ? (
                                        <code
                                            className={cn(
                                                'font-mono',
                                                'text-xs',
                                            )}
                                        >
                                            {c.scope}
                                        </code>
                                    ) : (
                                        <span
                                            className={cn(
                                                'text-muted-foreground',
                                            )}
                                        >
                                            —
                                        </span>
                                    )}
                                </td>
                                <td className={cn('px-3', 'py-2')}>
                                    <span
                                        className={cn(
                                            'flex',
                                            'gap-2',
                                            'items-center',
                                        )}
                                    >
                                        <OutcomeBadge outcome={c.outcome} />
                                        <span
                                            className={cn(
                                                'font-mono',
                                                'text-muted-foreground',
                                                'text-xs',
                                            )}
                                        >
                                            {c.status}
                                        </span>
                                    </span>
                                </td>
                                <td
                                    className={cn(
                                        'px-3',
                                        'py-2',
                                        'tabular-nums',
                                        'text-muted-foreground',
                                        'text-right',
                                        'text-xs',
                                    )}
                                >
                                    {__('%d ms', c.duration_ms)}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                {!loading && !error && items.length === 0 && (
                    <p
                        className={cn(
                            'p-6',
                            'text-center',
                            'text-muted-foreground',
                            'text-sm',
                        )}
                    >
                        {__('No calls yet.')}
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
                        {__('The calls couldn’t be loaded.')}
                    </AlertDescription>
                </Alert>
            )}
        </div>
    );
}
