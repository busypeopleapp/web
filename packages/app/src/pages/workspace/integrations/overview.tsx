import type { ReactNode } from 'react';

import {
    IntegrationListingRows,
    IntegrationScreenshots,
    IntegrationTags,
} from '@busypeople/app/pages/workspace/integrations/listing';
import {
    EventList,
    ScopeList,
    When,
} from '@busypeople/app/pages/workspace/integrations/parts';
import { useScopeDescriptions } from '@busypeople/app/pages/workspace/integrations/use-integrations';
import type { IntegrationsIntegrationOutput } from '@busypeople/server/client/api';
import { Badge } from '@busypeople/ui/components/badge';
import { User, UserAvatar } from '@busypeople/ui/components/user';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { ExternalLink } from 'lucide-react';

/** A label and its value, in the details list. */
function Row({ children, label }: { children: ReactNode; label: string }) {
    return (
        <>
            <dt className={cn('text-muted-foreground')}>{label}</dt>
            <dd className={cn('min-w-0')}>{children}</dd>
        </>
    );
}

/** A link out, its whole URL shown. */
function Out({ href }: { href: string }) {
    return (
        <a
            className={cn(
                'break-all',
                'gap-1',
                'hover:underline',
                'inline-flex',
                'items-center',
            )}
            href={href}
            rel="noopener noreferrer"
            target="_blank"
        >
            {href}
            <ExternalLink aria-hidden className={cn('shrink-0', 'size-3.5')} />
        </a>
    );
}

/**
 * What an integration is and may do: its bot, its site and manifest, what
 * its manifest tells about it (publisher, terms, license, help, catalog
 * fields), how it gets events and how they go, who added it, its scopes
 * and events, its screenshots.
 */
export function IntegrationOverview({
    integration,
}: {
    integration: IntegrationsIntegrationOutput;
}) {
    const { __, __p } = useI18N();
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const descriptions = useScopeDescriptions();
    const workspaceId = workspace?.id ?? '';
    const { webhook } = integration;

    return (
        <div className={cn('flex', 'flex-col', 'gap-6')}>
            {(integration.summary ||
                integration.categories.length > 0 ||
                integration.pricing) && (
                <div className={cn('flex', 'flex-col', 'gap-2')}>
                    {integration.summary && (
                        <p
                            className={cn('font-medium')}
                            data-slot="integration-summary"
                        >
                            {integration.summary}
                        </p>
                    )}
                    <IntegrationTags listing={integration} />
                </div>
            )}
            {integration.description && (
                <p className={cn('text-sm', 'whitespace-pre-line')}>
                    {integration.description}
                </p>
            )}
            <dl
                className={cn(
                    'gap-x-6',
                    'gap-y-2',
                    'grid',
                    'grid-cols-[auto_minmax(0,1fr)]',
                    'text-sm',
                )}
                data-slot="integration-details"
            >
                <Row label={__p('integration', 'Bot')}>
                    <span className={cn('flex', 'gap-2', 'items-center')}>
                        <UserAvatar
                            api={api}
                            id={integration.bot}
                            size="sm"
                            workspaceId={workspaceId}
                        />
                        <User
                            api={api}
                            id={integration.bot}
                            workspaceId={workspaceId}
                        />
                    </span>
                </Row>
                {integration.homepage_url && (
                    <Row label={__('Website')}>
                        <Out href={integration.homepage_url} />
                    </Row>
                )}
                <Row label={__('Manifest')}>
                    <Out href={integration.manifest_url} />
                </Row>
                <IntegrationListingRows legal listing={integration} />
                <Row label={__('Events sent')}>
                    {integration.delivery === 'webhook' &&
                    integration.webhook_url
                        ? __('By webhook, to %s', integration.webhook_url)
                        : __('Over its connection to BusyPeople (WebSocket)')}
                </Row>
                {webhook && (
                    <Row label={__('Webhook')}>
                        <span
                            className={cn(
                                'flex',
                                'flex-wrap',
                                'gap-2',
                                'items-center',
                            )}
                            data-slot="integration-webhook"
                        >
                            <Badge
                                variant={
                                    webhook.state === 'paused'
                                        ? 'destructive'
                                        : webhook.failing_since
                                          ? 'outline'
                                          : 'secondary'
                                }
                            >
                                {webhook.state === 'paused'
                                    ? __p('webhook-state', 'Paused')
                                    : webhook.failing_since
                                      ? __p('webhook-state', 'Failing')
                                      : __p('webhook-state', 'Working')}
                            </Badge>
                            <span className={cn('text-muted-foreground')}>
                                {__(
                                    '%d waiting, %d dropped',
                                    webhook.pending,
                                    webhook.dropped,
                                )}
                            </span>
                        </span>
                    </Row>
                )}
                <Row label={__('Added')}>
                    <span className={cn('flex', 'flex-wrap', 'gap-1')}>
                        <When at={integration.added_at} />
                        {integration.added_by && (
                            <>
                                <span className={cn('text-muted-foreground')}>
                                    {__p('integration-added', 'by')}
                                </span>
                                <User
                                    api={api}
                                    id={integration.added_by}
                                    workspaceId={workspaceId}
                                />
                            </>
                        )}
                    </span>
                </Row>
            </dl>
            <section className={cn('flex', 'flex-col', 'gap-2')}>
                <h3 className={cn('font-medium')}>
                    {__('What it may read and write')}
                </h3>
                <ScopeList
                    descriptions={descriptions}
                    scopes={integration.scopes}
                />
            </section>
            <section className={cn('flex', 'flex-col', 'gap-2')}>
                <h3 className={cn('font-medium')}>
                    {__('What it is told about')}
                </h3>
                <EventList events={integration.events} />
            </section>
            <IntegrationScreenshots screenshots={integration.screenshots} />
        </div>
    );
}
