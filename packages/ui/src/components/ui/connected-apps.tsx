import { type ReactNode, useState } from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import { clientLogoURL } from '@busypeople/lib/oauth/logo';
import { DATE_MED, formatDateTimeLocalized } from '@busypeople/lib/time/format';
import type {
    OauthCallOutput,
    OauthGrantOutput,
} from '@busypeople/server/client/api';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { Avatar } from '@busypeople/ui/components/avatar';
import { Badge } from '@busypeople/ui/components/badge';
import { Button } from '@busypeople/ui/components/button';
import { CallHistory } from '@busypeople/ui/components/call-history';
import { RelativeTime } from '@busypeople/ui/components/relative-time';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useOAuthResourceName from '@busypeople/ui/hooks/oauth/use-resource-name';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import type { LinkComponent } from '@busypeople/ui/layout/dashboard';
import { cn } from '@busypeople/ui/lib/utils';

import { ChevronDown, ChevronUp, Plug, Unplug } from 'lucide-react';

interface IConnectedAppsProps {
    /** Renders the app's links (the router's). */
    linkComponent?: LinkComponent;
    /** How to connect an app (the MCP block), under the list. */
    mcpAccess?: ReactNode;
}

/**
 * The AI apps the user connected to this workspace (MCP): each with its
 * access, when it was connected and last used, its calls over 30 days, its
 * history, and a way to disconnect it. With none, what connected apps are.
 */
function ConnectedApps({ linkComponent, mcpAccess }: IConnectedAppsProps) {
    const { __ } = useI18N();
    const { oauth: api } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id ?? '';
    const { data, error } = useAPIQuery(
        () => api.oauthGrantsGet(workspaceId),
        [api, workspaceId],
        '@busypeople/ui/components/connected-apps:grants',
    );
    // Disconnected here: gone from the list at once.
    const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set());
    const grants = data?.list.filter((g) => !removed.has(g.id));
    // An app connected to several resources (one grant each): which one
    // each grant is, said on it.
    const several = new Set(
        grants
            ?.map((g) => g.client.name)
            .filter((name, i, names) => names.indexOf(name) !== i),
    );

    let list: ReactNode;
    if (error) {
        list = (
            <Alert variant="destructive">
                <AlertDescription>
                    {__('Your connected apps couldn’t be loaded.')}
                </AlertDescription>
            </Alert>
        );
    } else if (!grants) {
        list = (
            <div aria-busy className={cn('flex', 'flex-col', 'gap-3')}>
                <Skeleton className={cn('h-24', 'w-full')} />
                <Skeleton className={cn('h-24', 'w-full')} />
            </div>
        );
    } else if (grants.length === 0) {
        list = (
            <Alert data-slot="connected-apps-empty">
                <Plug />
                <AlertTitle>{__('No connected apps')}</AlertTitle>
                <AlertDescription>
                    {__(
                        'Connect an AI app (Claude, ChatGPT, Cursor…) to read and act on this workspace for you, with your access. Add this workspace’s MCP URL, below, to the app: it asks you to sign in and approve, then shows up here.',
                    )}
                </AlertDescription>
            </Alert>
        );
    } else {
        list = (
            <ul className={cn('flex', 'flex-col', 'gap-3')}>
                {grants.map((grant) => (
                    <li key={grant.id}>
                        <ConnectedAppCard
                            grant={grant}
                            linkComponent={linkComponent}
                            showResource={several.has(grant.client.name)}
                            onDisconnected={() =>
                                setRemoved((r) => new Set(r).add(grant.id))
                            }
                        />
                    </li>
                ))}
            </ul>
        );
    }

    return (
        <div
            className={cn('flex', 'flex-col', 'gap-4')}
            data-slot="connected-apps"
        >
            {list}
            {mcpAccess}
        </div>
    );
}

/** One connected app: what it may do, its use, its history. */
function ConnectedAppCard({
    grant,
    linkComponent,
    onDisconnected,
    showResource,
}: {
    grant: OauthGrantOutput;
    linkComponent?: LinkComponent;
    onDisconnected: () => void;
    /** Says what the grant reaches (the app holds several). */
    showResource: boolean;
}) {
    const { __, __n, __p, locale } = useI18N();
    const { oauth: api, serverURL } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const [history, setHistory] = useState(false);
    const [failed, setFailed] = useState(false);
    const resourceName = useOAuthResourceName();
    const resource = resourceName(grant.resource);
    // MCP's access in words; another resource's scopes as they are.
    const access =
        grant.resource === 'mcp'
            ? grant.scopes.includes('mcp:write')
                ? __('Read and write')
                : __('Read only')
            : grant.scopes.join(', ');

    const disconnect = async () => {
        setFailed(false);
        try {
            await api.oauthGrantsIdDelete(workspace?.id ?? '', grant.id);
            onDisconnected();
        } catch (err) {
            getLogger(
                '@busypeople/ui/components/connected-apps:disconnect',
            ).debug('failed to disconnect an app', {
                grant: grant.id,
                ...describeError(err),
            });
            setFailed(true);
        }
    };

    return (
        <article
            aria-label={
                showResource
                    ? __p(
                          'connected-app-label',
                          '%s, %s',
                          grant.client.name,
                          resource,
                      )
                    : grant.client.name
            }
            className={cn(
                'bg-card',
                'border',
                'flex',
                'flex-col',
                'gap-3',
                'p-4',
                'rounded-lg',
            )}
            data-resource={grant.resource}
            data-slot="connected-app"
        >
            <div className={cn('flex', 'flex-wrap', 'gap-3', 'items-start')}>
                <Avatar
                    name={grant.client.name}
                    src={clientLogoURL(grant.client.logo_uri, serverURL, 128)}
                />
                <div
                    className={cn(
                        'flex',
                        'flex-1',
                        'flex-col',
                        'gap-0.5',
                        'min-w-0',
                    )}
                >
                    <div
                        className={cn(
                            'flex',
                            'flex-wrap',
                            'gap-2',
                            'items-center',
                        )}
                    >
                        <h3 className={cn('font-medium', 'text-sm')}>
                            {grant.client.name}
                        </h3>
                        {showResource && (
                            <Badge variant="outline">{resource}</Badge>
                        )}
                        <Badge
                            variant={
                                grant.scopes.includes('mcp:write')
                                    ? 'default'
                                    : 'secondary'
                            }
                        >
                            {access}
                        </Badge>
                        {grant.scopes.includes('mcp:invite') && (
                            <Badge>{__('Can invite external people')}</Badge>
                        )}
                    </div>
                    {grant.client.uri && (
                        <a
                            className={cn(
                                'hover:underline',
                                'text-muted-foreground',
                                'text-xs',
                                'truncate',
                                'w-fit',
                            )}
                            href={grant.client.uri}
                            rel="noreferrer noopener"
                            target="_blank"
                        >
                            {grant.client.uri}
                        </a>
                    )}
                </div>
                <Button
                    confirmOnClick={{
                        message: __(
                            '%s loses access to %s. You can connect it again from the app.',
                            grant.client.name,
                            workspace?.name ?? '',
                        ),
                        title: __('Disconnect %s?', grant.client.name),
                    }}
                    size="sm"
                    variant="destructive"
                    onClick={() => void disconnect()}
                >
                    <Unplug />
                    {__('Disconnect')}
                </Button>
            </div>
            <dl
                className={cn(
                    'gap-x-6',
                    'gap-y-1',
                    'grid',
                    'grid-cols-[auto_minmax(0,1fr)]',
                    'sm:grid-cols-[auto_minmax(0,1fr)_auto_minmax(0,1fr)_auto_minmax(0,1fr)]',
                    'text-sm',
                )}
            >
                <dt className={cn('text-muted-foreground')}>
                    {__('Connected on')}
                </dt>
                <dd>
                    {formatDateTimeLocalized(
                        grant.created_at,
                        locale,
                        DATE_MED,
                    )}
                </dd>
                <dt className={cn('text-muted-foreground')}>
                    {__('Last used')}
                </dt>
                <dd>
                    {grant.last_used_at ? (
                        <RelativeTime at={grant.last_used_at} />
                    ) : (
                        __p('connected-app-last-used', 'Never')
                    )}
                </dd>
                <dt className={cn('text-muted-foreground')}>
                    {__('Last 30 days')}
                </dt>
                <dd>
                    {__n(
                        '%d call',
                        '%d calls',
                        grant.calls_30d,
                        grant.calls_30d,
                    )}
                </dd>
            </dl>
            {failed && (
                <Alert variant="destructive">
                    <AlertDescription>
                        {__('The app couldn’t be disconnected. Try again.')}
                    </AlertDescription>
                </Alert>
            )}
            <div>
                <Button
                    aria-expanded={history}
                    size="sm"
                    variant="ghost"
                    onClick={() => setHistory((h) => !h)}
                >
                    {history ? <ChevronUp /> : <ChevronDown />}
                    {history ? __('Hide activity') : __('Show activity')}
                </Button>
            </div>
            {history && (
                <ConnectedAppCalls
                    grantId={grant.id}
                    linkComponent={linkComponent}
                />
            )}
        </article>
    );
}

/** An app's calls, newest first, its tools in words. */
function ConnectedAppCalls({
    grantId,
    linkComponent,
}: {
    grantId: string;
    linkComponent?: LinkComponent;
}) {
    const { oauth: api } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id ?? '';
    const toolLabel = useToolLabel();
    return (
        <CallHistory
            action={(call: OauthCallOutput) => ({
                label: toolLabel(call.tool),
                title: call.tool,
            })}
            deps={[api, grantId, workspaceId]}
            fetchPage={(range) =>
                api.oauthGrantsIdCallsGet(workspaceId, grantId, range)
            }
            linkComponent={linkComponent}
            name="@busypeople/ui/components/connected-apps:calls"
        />
    );
}

/**
 * The tools' names in words ("update_task" → "Updated a task"), the raw
 * name for a tool not known yet.
 */
function useToolLabel(): (tool: string) => string {
    const { __ } = useI18N();
    const labels: Record<string, string> = {
        answer_invitation: __('Answered an invitation'),
        create_document: __('Created a document'),
        create_event: __('Created an event'),
        create_task: __('Created a task'),
        find_free_slot: __('Looked for a free slot'),
        get_document: __('Read a document'),
        get_event: __('Read an event'),
        get_project: __('Read a project'),
        get_task: __('Read a task'),
        get_task_history: __('Read a task’s history'),
        list_calendars: __('Listed calendars'),
        list_channels: __('Listed channels'),
        list_documents: __('Listed documents'),
        list_events: __('Listed events'),
        list_labels: __('Listed labels'),
        list_milestones: __('Listed milestones'),
        list_notifications: __('Listed notifications'),
        list_project_members: __('Listed project members'),
        list_projects: __('Listed projects'),
        list_sprints: __('Listed sprints'),
        list_task_statuses: __('Listed task statuses'),
        list_tasks: __('Listed tasks'),
        mark_notifications_read: __('Marked notifications as read'),
        move_task: __('Moved a task'),
        post_message: __('Posted a message'),
        read_messages: __('Read messages'),
        search_documents: __('Searched documents'),
        search_members: __('Searched members'),
        search_messages: __('Searched messages'),
        update_event: __('Updated an event'),
        update_task: __('Updated a task'),
        whoami: __('Checked who you are'),
    };
    return (tool) => labels[tool] ?? tool;
}

export { ConnectedApps, type IConnectedAppsProps };
