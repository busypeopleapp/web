import { useEffect, useState } from 'react';

import { RouterLink } from '@busypeople/app/layouts/router-link';
import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import { useIsWorkspaceAdmin } from '@busypeople/app/layouts/use-workspace-admin';
import { IntegrationAddDialog } from '@busypeople/app/pages/workspace/integrations/add-dialog';
import { IntegrationNotices } from '@busypeople/app/pages/workspace/integrations/notices';
import {
    IntegrationLogo,
    IntegrationStateBadge,
} from '@busypeople/app/pages/workspace/integrations/parts';
import { useIntegrationFrames } from '@busypeople/app/pages/workspace/integrations/use-integrations';
import type { IntegrationsIntegrationOutput } from '@busypeople/server/client/api';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useMissedChanges from '@busypeople/ui/hooks/realtime/use-missed-changes';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { Blocks, ChevronRight, Plus } from 'lucide-react';

type Integration = IntegrationsIntegrationOutput;

/**
 * The workspace's integrations, for its admins: each with its state and
 * what it needs from them, a link to its page, and how many it may have.
 * Integrations are added by their manifest's URL.
 */
const Integrations = () => {
    const { __, __n } = useI18N();
    const { integrations: api } = useAPI();
    const { workspace } = useWorkspace();
    const { readOnly } = useWorkspaceState();
    // The server's rule: an admin by membership.
    const isAdmin = useIsWorkspaceAdmin({ instanceAdmins: false });
    const [adding, setAdding] = useState(false);
    // Read again after a change, here or elsewhere.
    const [round, setRound] = useState(0);
    const workspaceId = workspace?.id;

    const { data, error, loading } = useAPIQuery(
        () =>
            isAdmin && workspaceId
                ? api.integrationsGet(workspaceId)
                : Promise.resolve({ data: null }),
        [api, isAdmin, workspaceId, /* effect dep */ round],
        '@busypeople/app/pages/workspace/integrations/index:list',
    );
    // Removed elsewhere: gone at once, before reading again.
    const [list, setList] = useState<Integration[] | null>(null);
    useEffect(() => {
        if (!loading && data) setList(data.list);
    }, [data, loading]);

    useIntegrationFrames({
        onDeleted: (id) => {
            setList((all) => all?.filter((i) => i.id !== id) ?? null);
            setRound((r) => r + 1);
        },
        onUpdated: () => setRound((r) => r + 1),
    });
    useMissedChanges(() => setRound((r) => r + 1));

    const full = !!data && data.count >= data.max;
    useCompactPage({
        actions:
            isAdmin && !readOnly && !full
                ? [
                      {
                          icon: Plus,
                          label: __('Add an integration'),
                          onClick: () => setAdding(true),
                      },
                  ]
                : [],
        description: __(
            'Services that work in this workspace through their bot: people ask them by mentioning them.',
        ),
        title: __('Integrations'),
    });

    if (!isAdmin) {
        return (
            <Alert>
                <AlertDescription>
                    {__('Only workspace admins can manage its integrations.')}
                </AlertDescription>
            </Alert>
        );
    }
    if (error && !list) {
        return (
            <Alert variant="destructive">
                <AlertTitle>{__('Error')}</AlertTitle>
                <AlertDescription>
                    {__('The integrations couldn’t be loaded.')}
                </AlertDescription>
            </Alert>
        );
    }
    if (!list || !data) {
        return <Skeleton className={cn('h-64', 'rounded-xl')} />;
    }

    return (
        <div className={cn('flex', 'flex-col', 'gap-4')}>
            <div
                className={cn(
                    'flex',
                    'flex-wrap',
                    'gap-3',
                    'items-center',
                    'justify-between',
                )}
            >
                <span
                    className={cn(
                        'tabular-nums',
                        'text-muted-foreground',
                        'text-sm',
                    )}
                    data-slot="integrations-count"
                >
                    {__n(
                        '%d integration',
                        '%d integrations',
                        list.length,
                        list.length,
                    )}
                    {' · '}
                    {__('%d at most', data.max)}
                </span>
                {full && (
                    <span className={cn('text-muted-foreground', 'text-sm')}>
                        {__(
                            'The workspace has as many integrations as it may.',
                        )}
                    </span>
                )}
            </div>
            {list.length === 0 ? (
                <div
                    className={cn(
                        'border',
                        'border-dashed',
                        'flex',
                        'flex-col',
                        'gap-3',
                        'items-center',
                        'justify-center',
                        'min-h-48',
                        'p-6',
                        'rounded-xl',
                        'text-center',
                        'text-muted-foreground',
                        'text-sm',
                    )}
                >
                    <Blocks aria-hidden className={cn('size-5')} />
                    {__(
                        'No integrations yet. Add one with the URL of its manifest, given by its developer.',
                    )}
                    {!readOnly && !full && (
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setAdding(true)}
                        >
                            <Plus className={cn('size-4')} />
                            {__('Add an integration')}
                        </Button>
                    )}
                </div>
            ) : (
                <ul
                    aria-label={__('Integrations')}
                    className={cn('flex', 'flex-col', 'gap-3')}
                >
                    {list.map((integration) => (
                        <li
                            className={cn(
                                'bg-card',
                                'border',
                                'flex',
                                'flex-col',
                                'gap-3',
                                'p-4',
                                'rounded-xl',
                            )}
                            data-slot="integration-row"
                            data-state={integration.state}
                            key={integration.id}
                        >
                            <RouterLink
                                className={cn(
                                    'flex',
                                    'gap-3',
                                    'group',
                                    'items-center',
                                    'min-w-0',
                                )}
                                href={`/workspace/integrations/${encodeURIComponent(integration.id)}`}
                            >
                                <IntegrationLogo
                                    name={integration.name}
                                    src={integration.logo_url}
                                />
                                <span
                                    className={cn(
                                        'flex',
                                        'flex-1',
                                        'flex-col',
                                        'min-w-0',
                                    )}
                                >
                                    <span
                                        className={cn(
                                            'font-medium',
                                            'group-hover:underline',
                                            'truncate',
                                        )}
                                    >
                                        {integration.name}
                                    </span>
                                    <span
                                        className={cn(
                                            'text-muted-foreground',
                                            'text-xs',
                                            'truncate',
                                        )}
                                    >
                                        @{integration.handle}
                                        {integration.description &&
                                            ` · ${integration.description}`}
                                    </span>
                                </span>
                                <IntegrationStateBadge
                                    integration={integration}
                                />
                                <ChevronRight
                                    aria-hidden
                                    className={cn(
                                        'shrink-0',
                                        'size-4',
                                        'text-muted-foreground',
                                    )}
                                />
                            </RouterLink>
                            <IntegrationNotices
                                compact
                                integration={integration}
                                onChanged={() => setRound((r) => r + 1)}
                            />
                        </li>
                    ))}
                </ul>
            )}
            <IntegrationAddDialog open={adding} onOpenChange={setAdding} />
        </div>
    );
};

export default Integrations;
