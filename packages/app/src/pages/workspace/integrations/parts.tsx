import type { Switch } from '@busypeople/app/pages/workspace/integrations/schema';
import { formatDateTimeLocalized } from '@busypeople/lib/time/format';
import type { IntegrationsIntegrationOutput } from '@busypeople/server/client/api';
import { Avatar } from '@busypeople/ui/components/avatar';
import { Badge } from '@busypeople/ui/components/badge';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Plus } from 'lucide-react';

type Integration = IntegrationsIntegrationOutput;

/**
 * An integration's logo on a rounded square; its initials without one, or
 * when it can't be loaded. From the API; before it's added, an older one
 * leaves it on the integration's own server, told nothing of the page.
 */
export function IntegrationLogo({
    className,
    name,
    size = 'lg',
    src,
}: {
    className?: string;
    name: string;
    size?: 'default' | 'lg' | 'xl';
    src?: null | string;
}) {
    return (
        <Avatar
            className={cn('rounded-md', className)}
            name={name}
            referrerPolicy="no-referrer"
            size={size}
            src={src ?? undefined}
        />
    );
}

/** Where an integration stands, as a badge. */
export function IntegrationStateBadge({
    integration,
}: {
    integration: Pick<Integration, 'state'>;
}) {
    const { __p } = useI18N();
    switch (integration.state) {
        case 'active':
            return (
                <Badge data-state="active" variant="secondary">
                    {__p('integration-state', 'Active')}
                </Badge>
            );
        case 'setup_pending':
            return (
                <Badge data-state="setup_pending" variant="outline">
                    {__p('integration-state', 'Setup to finish')}
                </Badge>
            );
        case 'update_pending':
            return (
                <Badge data-state="update_pending" variant="outline">
                    {__p('integration-state', 'Update to approve')}
                </Badge>
            );
        case 'webhooks_paused':
            return (
                <Badge data-state="webhooks_paused" variant="destructive">
                    {__p('integration-state', 'Webhooks paused')}
                </Badge>
            );
        default:
            return (
                <Badge data-state="stopped" variant="destructive">
                    {__p('integration-state', 'Stopped')}
                </Badge>
            );
    }
}

/** Why integrations are stopped: the switch that is off. */
export function StoppedReason({ by }: { by: null | Switch }) {
    const { __ } = useI18N();
    switch (by) {
        case 'instance':
            return (
                <>
                    {__(
                        'Integrations are turned off on this BusyPeople instance. Its administrators can turn them on.',
                    )}
                </>
            );
        case 'plan':
            return (
                <>{__('The workspace’s plan doesn’t include integrations.')}</>
            );
        case 'workspace':
            return (
                <>
                    {__(
                        'Integrations are turned off in this workspace’s settings.',
                    )}
                </>
            );
        default:
            return <>{__('Integrations are turned off.')}</>;
    }
}

/**
 * The scopes granted, or asked for, each with what it allows; the ones an
 * update adds marked as new.
 */
export function ScopeList({
    added,
    descriptions,
    scopes,
}: {
    added?: string[];
    descriptions: ReadonlyMap<string, string>;
    scopes: string[];
}) {
    const { __, __p } = useI18N();
    if (!scopes.length) {
        return (
            <p className={cn('text-muted-foreground', 'text-sm')}>
                {__('No access to the workspace’s data.')}
            </p>
        );
    }
    const isAdded = new Set(added);
    return (
        <ul
            className={cn('border', 'divide-y', 'rounded-md', 'text-sm')}
            data-slot="integration-scopes"
        >
            {scopes.map((scope) => (
                <li
                    className={cn(
                        'flex',
                        'flex-col',
                        'gap-0.5',
                        'px-3',
                        'py-2',
                    )}
                    data-added={isAdded.has(scope) || undefined}
                    key={scope}
                >
                    <span className={cn('flex', 'gap-2', 'items-center')}>
                        <code className={cn('font-mono', 'text-xs')}>
                            {scope}
                        </code>
                        {isAdded.has(scope) && (
                            <Badge variant="outline">
                                <Plus aria-hidden />
                                {__p('integration-scope', 'New')}
                            </Badge>
                        )}
                    </span>
                    {descriptions.get(scope) && (
                        <span className={cn('text-muted-foreground')}>
                            {descriptions.get(scope)}
                        </span>
                    )}
                </li>
            ))}
        </ul>
    );
}

/** The events an integration receives, the ones an update adds marked. */
export function EventList({
    added,
    events,
}: {
    added?: string[];
    events: string[];
}) {
    const { __ } = useI18N();
    if (!events.length) {
        return (
            <p className={cn('text-muted-foreground', 'text-sm')}>
                {__('No events.')}
            </p>
        );
    }
    const isAdded = new Set(added);
    return (
        <ul
            className={cn('flex', 'flex-wrap', 'gap-1.5')}
            data-slot="integration-events"
        >
            {events.map((event) => (
                <li key={event}>
                    <Badge
                        className={cn('font-mono')}
                        variant={isAdded.has(event) ? 'default' : 'outline'}
                    >
                        {isAdded.has(event) && <Plus aria-hidden />}
                        {event}
                    </Badge>
                </li>
            ))}
        </ul>
    );
}

/** A date and time, in the user's locale. */
export function When({ at }: { at: null | string | undefined }) {
    const { locale } = useI18N();
    if (!at) return <>—</>;
    return (
        <time className={cn('tabular-nums')} dateTime={at}>
            {formatDateTimeLocalized(at, locale)}
        </time>
    );
}
