import { useMemo, useState } from 'react';

import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import { useCurrentGroup } from '@busypeople/app/pages/workspace/project-groups/group-context';
import { useGroupBreadcrumb } from '@busypeople/app/pages/workspace/project-groups/use-group-breadcrumb';
import { useGroupEvents } from '@busypeople/app/pages/workspace/project-groups/use-group-events';
import { groupStatusesApi } from '@busypeople/app/pages/workspace/projects/statuses-api';
import { StatusesCard } from '@busypeople/app/pages/workspace/projects/statuses-card';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useMissedChanges from '@busypeople/ui/hooks/realtime/use-missed-changes';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

/**
 * A project group's task statuses, used by the projects of the group that
 * take their group's: managed by those who manage the group, read by the
 * others. The same editor as a project's, its graph view included.
 */
const GroupStatuses = () => {
    const { __ } = useI18N();
    const { group, groupId } = useCurrentGroup();
    const { projectGroups: groupsApi } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id ?? '';

    // Read again after a change here, or heard live.
    const [version, setVersion] = useState(0);
    const reload = () => setVersion((v) => v + 1);
    useGroupEvents((event) => {
        if (event.group === groupId && event.type === 'statuses.changed') {
            reload();
        }
    });
    useMissedChanges(reload);

    const { data, error } = useAPIQuery(
        () => groupsApi.projectGroupsIdTaskStatusesGet(workspaceId, groupId),
        [groupsApi, groupId, workspaceId, /* effect dep */ version],
        '@busypeople/app/pages/workspace/project-groups/statuses',
    );
    const statuses = useMemo(() => data?.list ?? [], [data]);

    const api = useMemo(
        () =>
            group.can_manage
                ? groupStatusesApi(groupsApi, workspaceId, groupId)
                : null,
        [group.can_manage, groupsApi, workspaceId, groupId],
    );

    const groupCrumbs = useGroupBreadcrumb();
    useCompactPage({
        breadcrumb: groupCrumbs({ label: __('Task statuses') }),
        description: __(
            'The statuses the tasks of its projects go through, in the projects that use their group’s statuses.',
        ),
        title: __('Task statuses'),
    });

    return (
        <div
            className={cn('flex', 'flex-col', 'gap-4', 'w-full')}
            data-slot="group-statuses-page"
        >
            {error && (
                <Alert variant="destructive">
                    <AlertTitle>{__('Error')}</AlertTitle>
                    <AlertDescription>
                        {__('Failed to load task statuses.')}
                    </AlertDescription>
                </Alert>
            )}
            <StatusesCard
                api={api}
                description={__(
                    'Statuses define the directed graph of task transitions. Tasks with no status are conceptually "todo".',
                )}
                statuses={statuses}
                onChanged={reload}
            >
                <p className={cn('text-muted-foreground', 'text-sm')}>
                    {__(
                        'Only the projects of the group that use its statuses see them; a project using its own statuses keeps them. Each project chooses in its settings.',
                    )}
                </p>
            </StatusesCard>
        </div>
    );
};

export default GroupStatuses;
