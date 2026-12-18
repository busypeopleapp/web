import { useEffect, useState } from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import type { ProjectgroupsProjectGroupOutput } from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/** The groups read: the first ones, by name. */
const GROUPS_LIMIT = 100;

/**
 * The project groups the user sees, read again each time the palette
 * opens (none until then, and none when the read fails).
 */
export function usePaletteGroups(
    open: boolean,
): ProjectgroupsProjectGroupOutput[] {
    const { projectGroups } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const [groups, setGroups] = useState<ProjectgroupsProjectGroupOutput[]>([]);

    const workspaceId = workspace?.id;
    useEffect(() => {
        if (!open || !workspaceId) return;
        const controller = new AbortController();
        projectGroups
            .projectGroupsGet(workspaceId, `items=0-${GROUPS_LIMIT - 1}`, {
                signal: controller.signal,
            })
            .then((res) => setGroups(res.data.list))
            .catch((err: unknown) => {
                if (controller.signal.aborted) return;
                getLogger('@busypeople/app/layouts/palette/use-groups').warn(
                    'failed to load project groups',
                    { workspaceId, ...describeError(err) },
                );
            });
        return () => controller.abort();
    }, [getLogger, open, projectGroups, workspaceId]);

    return groups;
}
