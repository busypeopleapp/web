import { useCallback } from 'react';

import { useProjectMilestones } from '@busypeople/app/pages/workspace/projects/milestones/context';
import { useCurrentProject } from '@busypeople/app/pages/workspace/projects/project-context';
import useAPI from '@busypeople/ui/hooks/api/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/**
 * Creates a milestone with only a name in the current project, reloads the
 * project's milestones, and resolves with the new milestone's id. Rejects
 * with the API error (a conflict when the name is taken).
 */
export function useCreateMilestone(): (name: string) => Promise<string> {
    const { projects: projectsApi } = useAPI();
    const { workspace } = useWorkspace();
    const { projectId } = useCurrentProject();
    const { reload } = useProjectMilestones();

    return useCallback(
        async (name: string) => {
            if (!workspace) throw new Error('No workspace selected');
            const res = await projectsApi.projectsIdMilestonesPost(
                workspace.id,
                projectId,
                { name: name.trim() },
            );
            reload();
            return res.data.id;
        },
        [projectsApi, workspace, projectId, reload],
    );
}
