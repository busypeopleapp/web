import { useProjectLabels } from '@busypeople/app/pages/workspace/projects/labels/context';
import { useCurrentProject } from '@busypeople/app/pages/workspace/projects/project-context';
import type { ILabelCategoryValues } from '@busypeople/lib/labels/types';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/**
 * The project's label categories with how many tasks (not archived) carry
 * each value and leave each category unset, read while `enabled`, again
 * when the labels change or `version` moves (the tasks changed). Without
 * counts yet: the categories as they are.
 */
export function useProjectLabelCounts(
    enabled: boolean,
    version = 0,
): ILabelCategoryValues[] {
    const { projects: api } = useAPI();
    const { workspace } = useWorkspace();
    const { projectId } = useCurrentProject();
    const { categories } = useProjectLabels();
    const workspaceId = workspace?.id ?? '';
    const { data } = useAPIQuery(
        () =>
            enabled
                ? api.projectsIdLabelsGet(workspaceId, projectId, true)
                : Promise.resolve({ data: null }),
        [
            api,
            enabled,
            projectId,
            workspaceId,
            /* effect dep */ categories,
            /* effect dep */ version,
        ],
        '@busypeople/app/pages/workspace/projects/labels/use-counts',
    );
    if (!enabled || !data) return categories;
    return data.list.map((c) => ({ ...c, values: c.values ?? [] }));
}
