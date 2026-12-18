import { useMemo } from 'react';

import { useIsWorkspaceAdmin } from '@busypeople/app/layouts/use-workspace-admin';
import { useDocumentLabels } from '@busypeople/app/pages/workspace/docs/properties/use-labels';
import type { ILabelsAdmin } from '@busypeople/app/pages/workspace/labels/admin';
import { LabelsCard } from '@busypeople/app/pages/workspace/labels/settings';
import useAPI from '@busypeople/ui/hooks/api/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';

/**
 * The workspace's page labels: managed by workspace admins, shown to the
 * other members.
 */
export function WorkspaceLabelsCard() {
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const isAdmin = useIsWorkspaceAdmin({ instanceAdmins: false });
    // A read-only workspace: shown, not managed.
    const { readOnly } = useWorkspaceState();
    const canManage = isAdmin && !readOnly;
    // With counts: deleting says how many pages lose a value.
    const { categories, reload } = useDocumentLabels({ counts: true });
    const workspaceId = workspace?.id ?? '';

    const admin = useMemo<ILabelsAdmin>(
        () => ({
            createCategory: (input) =>
                api.documentsLabelsPost(workspaceId, input),
            createValue: (categoryId, input) =>
                api.documentsLabelsCategoryIdValuesPost(
                    workspaceId,
                    categoryId,
                    input,
                ),
            deleteCategory: (categoryId) =>
                api.documentsLabelsCategoryIdDelete(workspaceId, categoryId),
            deleteValue: (categoryId, valueId) =>
                api.documentsLabelsCategoryIdValuesValueIdDelete(
                    workspaceId,
                    categoryId,
                    valueId,
                ),
            updateCategory: (categoryId, patch) =>
                api.documentsLabelsCategoryIdPatch(
                    workspaceId,
                    categoryId,
                    patch,
                ),
            updateValue: (categoryId, valueId, patch) =>
                api.documentsLabelsCategoryIdValuesValueIdPatch(
                    workspaceId,
                    categoryId,
                    valueId,
                    patch,
                ),
        }),
        [api, workspaceId],
    );

    return (
        <LabelsCard
            admin={admin}
            canManage={canManage}
            categories={categories ?? []}
            itemsPath={(expression) =>
                `/docs?labels=${encodeURIComponent(expression)}`
            }
            reload={reload}
            scope="pages"
        />
    );
}
