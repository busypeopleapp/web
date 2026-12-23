import { useState } from 'react';
import { Link } from 'react-router';

import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import { useIsWorkspaceAdmin } from '@busypeople/app/layouts/use-workspace-admin';
import { groupPath } from '@busypeople/app/pages/workspace/project-groups/group-context';
import { useGroupEvents } from '@busypeople/app/pages/workspace/project-groups/use-group-events';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import { Icon } from '@busypeople/ui/components/icon';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQueryPaginated from '@busypeople/ui/hooks/api/use-query-paginated';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useMissedChanges from '@busypeople/ui/hooks/realtime/use-missed-changes';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { Folders, FolderTree, Home, Lock, Plus, Users } from 'lucide-react';

const PAGE_SIZE = 50;

/**
 * The project groups the user sees, by name. Workspace admins create
 * them.
 */
const GroupsList = () => {
    const { __, __n } = useI18N();
    const { projectGroups: groupsApi } = useAPI();
    const { workspace } = useWorkspace();
    // As the server checks it: a workspace admin by membership.
    const workspaceAdmin = useIsWorkspaceAdmin({ instanceAdmins: false });
    const { readOnly } = useWorkspaceState();

    // A group changed, deleted or its members changed: read again.
    const [round, setRound] = useState(0);
    useGroupEvents((event) => {
        // Labels and statuses don't show here.
        if (event.type === 'labels.changed') return;
        if (event.type === 'statuses.changed') return;
        setRound((r) => r + 1);
    });
    useMissedChanges(() => setRound((r) => r + 1));

    const {
        done,
        error,
        items: groups,
        resetKey,
        sentinelRef,
    } = useAPIQueryPaginated(
        (range) => groupsApi.projectGroupsGet(workspace?.id ?? '', range),
        PAGE_SIZE,
        [groupsApi, workspace, round],
        '@busypeople/app/pages/workspace/project-groups/list:groups',
    );

    useCompactPage({
        actions:
            workspaceAdmin && !readOnly
                ? [
                      {
                          href: '/new/project-group',
                          icon: Plus,
                          label: __('Create project group'),
                      },
                  ]
                : [],
        breadcrumb: [
            { href: '/', icon: Home, label: __('Home') },
            { icon: FolderTree, label: __('Project groups') },
        ],
        description: __('Projects gathered by team, client or theme.'),
        title: __('Project groups'),
    });

    return (
        <div
            className={cn(
                'flex',
                'flex-1',
                'flex-col',
                'gap-6',
                'min-h-0',
                'w-full',
            )}
        >
            {error && (
                <Alert variant="destructive">
                    <AlertTitle>{__('Error')}</AlertTitle>
                    <AlertDescription>
                        {__('Failed to load the project groups.')}
                    </AlertDescription>
                </Alert>
            )}
            <Card>
                <CardHeader>
                    <CardTitle>{__('Project groups')}</CardTitle>
                    <CardDescription>
                        {__('The project groups you can see.')}
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    {groups.length === 0 && done ? (
                        <p className={cn('text-muted-foreground', 'text-sm')}>
                            {__('No project groups yet.')}
                        </p>
                    ) : (
                        <div
                            className={cn('max-h-[60vh]', 'overflow-y-auto')}
                            key={resetKey}
                        >
                            <ul
                                className={cn(
                                    'flex',
                                    'flex-col',
                                    'gap-2',
                                    'pr-2',
                                )}
                            >
                                {groups.map((g) => (
                                    <li key={g.id}>
                                        <Link
                                            className={cn(
                                                'border',
                                                'flex',
                                                'flex-wrap',
                                                'gap-3',
                                                'hover:bg-accent/30',
                                                'items-center',
                                                'justify-between',
                                                'p-3',
                                                'rounded-md',
                                                'transition-colors',
                                            )}
                                            to={groupPath(g.slug)}
                                        >
                                            <span
                                                className={cn(
                                                    'flex',
                                                    'gap-3',
                                                    'items-center',
                                                    'min-w-0',
                                                )}
                                            >
                                                <Icon
                                                    className={cn(
                                                        'shrink-0',
                                                        'size-5',
                                                        'text-muted-foreground',
                                                    )}
                                                    default={Folders}
                                                    lucide={g.lucide_icon}
                                                />
                                                <span
                                                    className={cn(
                                                        'flex',
                                                        'flex-col',
                                                        'min-w-0',
                                                    )}
                                                >
                                                    <span
                                                        className={cn(
                                                            'font-medium',
                                                            'text-sm',
                                                            'truncate',
                                                        )}
                                                    >
                                                        {g.name}
                                                    </span>
                                                    {g.description && (
                                                        <span
                                                            className={cn(
                                                                'text-muted-foreground',
                                                                'text-xs',
                                                                'truncate',
                                                            )}
                                                        >
                                                            {g.description}
                                                        </span>
                                                    )}
                                                </span>
                                            </span>
                                            <span
                                                className={cn(
                                                    'flex',
                                                    'gap-3',
                                                    'items-center',
                                                    'text-muted-foreground',
                                                    'text-xs',
                                                )}
                                            >
                                                {g.private && (
                                                    <span
                                                        className={cn(
                                                            'flex',
                                                            'gap-1',
                                                            'items-center',
                                                        )}
                                                    >
                                                        <Lock
                                                            className={cn(
                                                                'size-3.5',
                                                            )}
                                                        />
                                                        {__('Private')}
                                                    </span>
                                                )}
                                                <span>
                                                    {__n(
                                                        '%1$d project',
                                                        '%1$d projects',
                                                        g.projects_count,
                                                        g.projects_count,
                                                    )}
                                                </span>
                                                <span
                                                    className={cn(
                                                        'flex',
                                                        'gap-1',
                                                        'items-center',
                                                    )}
                                                >
                                                    <Users
                                                        className={cn(
                                                            'size-3.5',
                                                        )}
                                                    />
                                                    {__n(
                                                        '%1$d member',
                                                        '%1$d members',
                                                        g.members_count,
                                                        g.members_count,
                                                    )}
                                                </span>
                                            </span>
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                            {!done && (
                                <div className={cn('h-1')} ref={sentinelRef} />
                            )}
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    );
};

export default GroupsList;
