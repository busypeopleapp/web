import type { DocumentsFolderOutput } from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery, {
    type IUseAPIQueryResult,
} from '@busypeople/ui/hooks/api/use-query';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/**
 * A project's documents folder: the one of this project in /projects. Null
 * once read when there's none (or the user can't see it).
 */
export function useProjectFolder(
    projectId: string,
    round = 0,
): IUseAPIQueryResult<DocumentsFolderOutput | null> {
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id ?? '';
    return useAPIQuery(
        async () => {
            if (!projectId || !workspaceId) return { data: null };
            const root = await api.documentsTreeGet(workspaceId, null);
            const projects = root.data.folders.find(
                (f) => f.system === 'projects',
            );
            if (!projects) return { data: null };
            const level = await api.documentsTreeGet(workspaceId, projects.id);
            return {
                data:
                    level.data.folders.find((f) => f.project === projectId) ??
                    null,
            };
        },
        [api, projectId, workspaceId, /* effect dep */ round],
        '@busypeople/app/pages/workspace/projects/use-project-folder',
    );
}
