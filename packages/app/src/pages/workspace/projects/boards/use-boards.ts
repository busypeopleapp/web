import { useCallback, useEffect, useState } from 'react';

import type { Board } from '@busypeople/app/pages/workspace/projects/boards/permissions';
import { isLastPage } from '@busypeople/lib/http/content-range';
import useAPI from '@busypeople/ui/hooks/api/use';

const PAGE_SIZE = 100;

/**
 * The boards of a project the user sees: their own and the shared ones,
 * sorted by name. `reload` fetches them again, keeping the current list
 * until the new one arrives so the tabs do not flicker.
 */
export function useProjectBoards(
    workspaceId: string | undefined,
    projectId: string | undefined,
) {
    const { projects: projectsApi } = useAPI();
    const [boards, setBoards] = useState<Board[]>([]);
    const [loaded, setLoaded] = useState(false);
    const [tick, setTick] = useState(0);

    useEffect(() => {
        if (!workspaceId || !projectId) {
            return;
        }
        let cancelled = false;
        const fetchAll = async () => {
            const all: Board[] = [];
            for (;;) {
                const res = await projectsApi.projectsIdBoardsGet(
                    workspaceId,
                    projectId,
                    `items=${all.length}-${all.length + PAGE_SIZE - 1}`,
                );
                all.push(...res.data.list);
                if (isLastPage(res, res.data.list.length, PAGE_SIZE)) {
                    return all;
                }
            }
        };
        fetchAll()
            .then((list) => {
                if (!cancelled) setBoards(list);
            })
            .catch(() => {})
            .finally(() => {
                if (!cancelled) setLoaded(true);
            });
        return () => {
            cancelled = true;
        };
    }, [projectsApi, workspaceId, projectId, /* effect dep */ tick]);

    // Another project: forget the previous list.
    useEffect(() => {
        setBoards([]);
        setLoaded(false);
    }, [/* effect dep */ projectId]);

    const reload = useCallback(() => setTick((t) => t + 1), []);

    return { boards, loaded, reload };
}
