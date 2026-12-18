import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/** How many of the user's tasks Home shows. */
const MY_TASKS_SHOWN = 7;

/**
 * The user's open tasks across their projects, as the server orders them:
 * late (oldest first), due today, later, then undated (current sprint
 * first). `total` counts them all.
 */
export function useMyTasks() {
    const { projects: api } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id ?? '';
    return useAPIQuery(
        async () => {
            if (!workspaceId) return { data: null };
            const r = await api.projectsTasksMineGet(
                workspaceId,
                `items=0-${MY_TASKS_SHOWN - 1}`,
            );
            const range = String(r.headers['content-range'] ?? '');
            const total = Number(range.split('/')[1]);
            return {
                data: {
                    list: r.data.list,
                    total: Number.isFinite(total) ? total : r.data.list.length,
                },
            };
        },
        [api, workspaceId],
        '@busypeople/app/pages/workspace/home:tasks',
    );
}
