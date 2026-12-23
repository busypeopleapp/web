import * as React from 'react';

import { useGroupEvents } from '@busypeople/app/pages/workspace/project-groups/use-group-events';
import { describeError } from '@busypeople/lib/error/describe';
import type { ProjectgroupsProjectGroupOutput } from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useMissedChanges from '@busypeople/ui/hooks/realtime/use-missed-changes';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

// The groups read at once: as the move card and the projects list do.
const GROUPS_LIMIT = 100;

/**
 * The project groups the user may create a project in (`can_create_project`:
 * their admins and workspace admins), read again when a group changes.
 * `loaded` is false until the first answer; `failed` tells the last read
 * failed.
 */
export function useCreatableGroups(): {
    failed: boolean;
    groups: ProjectgroupsProjectGroupOutput[];
    loaded: boolean;
} {
    const { projectGroups: groupsApi } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const workspaceId = workspace?.id;

    const [groups, setGroups] = React.useState<
        ProjectgroupsProjectGroupOutput[]
    >([]);
    const [loaded, setLoaded] = React.useState(false);
    const [failed, setFailed] = React.useState(false);
    // A group created, renamed, deleted, or its admins changed.
    const [round, setRound] = React.useState(0);
    useGroupEvents((event) => {
        if (event.type === 'labels.changed') return;
        if (event.type === 'statuses.changed') return;
        setRound((r) => r + 1);
    });
    useMissedChanges(() => setRound((r) => r + 1));

    React.useEffect(() => {
        if (!workspaceId) return;
        const controller = new AbortController();
        groupsApi
            .projectGroupsGet(workspaceId, `items=0-${GROUPS_LIMIT - 1}`, {
                signal: controller.signal,
            })
            .then((res) => {
                setGroups(res.data.list.filter((g) => g.can_create_project));
                setLoaded(true);
                setFailed(false);
            })
            .catch((err: unknown) => {
                if (controller.signal.aborted) return;
                setFailed(true);
                getLogger(
                    '@busypeople/app/pages/workspace/project-groups/use-creatable-groups',
                ).warn('failed to load project groups, none offered', {
                    workspaceId,
                    ...describeError(err),
                });
            });
        return () => controller.abort();
    }, [getLogger, groupsApi, workspaceId, /* effect dep */ round]);

    return { failed, groups, loaded };
}
