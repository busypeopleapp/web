import { useMemo } from 'react';

import { RouterLink } from '@busypeople/app/layouts/router-link';
import type { ILabelsAdmin } from '@busypeople/app/pages/workspace/labels/admin';
import { LabelsCard } from '@busypeople/app/pages/workspace/labels/settings';
import { groupPath } from '@busypeople/app/pages/workspace/project-groups/group-context';
import { useProjectLabels } from '@busypeople/app/pages/workspace/projects/labels/context';
import { useProjectLabelCounts } from '@busypeople/app/pages/workspace/projects/labels/use-counts';
import { useCurrentProject } from '@busypeople/app/pages/workspace/projects/project-context';
import { projectPath } from '@busypeople/app/pages/workspace/projects/project-tab';
import { ManagedByGroupNote } from '@busypeople/ui/components/managed-by-group-note';
import useAPI from '@busypeople/ui/hooks/api/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/**
 * The current project's task labels, in its settings: its own, and its
 * group's, read-only here (changed in the group's labels).
 */
export function ProjectLabelsCard({ canManage }: { canManage: boolean }) {
    const { projects: api } = useAPI();
    const { workspace } = useWorkspace();
    const { project, projectId, slug } = useCurrentProject();
    const group = project.project_group;
    const { reload } = useProjectLabels();
    // With counts: deleting says how many tasks lose a value.
    const categories = useProjectLabelCounts(true);
    const workspaceId = workspace?.id ?? '';

    const admin = useMemo<ILabelsAdmin>(
        () => ({
            createCategory: (input) =>
                api.projectsIdLabelsPost(workspaceId, projectId, input),
            createValue: (categoryId, input) =>
                api.projectsIdLabelsCategoryIdValuesPost(
                    workspaceId,
                    projectId,
                    categoryId,
                    input,
                ),
            deleteCategory: (categoryId) =>
                api.projectsIdLabelsCategoryIdDelete(
                    workspaceId,
                    projectId,
                    categoryId,
                ),
            deleteValue: (categoryId, valueId) =>
                api.projectsIdLabelsCategoryIdValuesValueIdDelete(
                    workspaceId,
                    projectId,
                    categoryId,
                    valueId,
                ),
            updateCategory: (categoryId, patch) =>
                api.projectsIdLabelsCategoryIdPatch(
                    workspaceId,
                    projectId,
                    categoryId,
                    patch,
                ),
            updateValue: (categoryId, valueId, patch) =>
                api.projectsIdLabelsCategoryIdValuesValueIdPatch(
                    workspaceId,
                    projectId,
                    categoryId,
                    valueId,
                    patch,
                ),
        }),
        [api, projectId, workspaceId],
    );

    return (
        <LabelsCard
            admin={admin}
            canManage={canManage}
            categories={categories}
            itemsPath={(expression) =>
                `${projectPath(slug, 'tasks')}?labels=${encodeURIComponent(expression)}`
            }
            readOnlyNote={(category) =>
                category.scope === 'group' ? (
                    <ManagedByGroupNote
                        group={group?.name ?? ''}
                        href={
                            group?.visible && group.slug
                                ? groupPath(group.slug, 'labels')
                                : undefined
                        }
                        linkComponent={RouterLink}
                    />
                ) : null
            }
            reload={reload}
            scope="tasks"
        />
    );
}
