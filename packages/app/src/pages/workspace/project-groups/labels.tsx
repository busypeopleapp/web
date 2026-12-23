import { useMemo, useState } from 'react';

import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import type { ILabelsAdmin } from '@busypeople/app/pages/workspace/labels/admin';
import { LabelsCard } from '@busypeople/app/pages/workspace/labels/settings';
import { useCurrentGroup } from '@busypeople/app/pages/workspace/project-groups/group-context';
import { useGroupBreadcrumb } from '@busypeople/app/pages/workspace/project-groups/use-group-breadcrumb';
import { useGroupEvents } from '@busypeople/app/pages/workspace/project-groups/use-group-events';
import type { ILabelCategoryValues } from '@busypeople/lib/labels/types';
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
 * A project group's label categories, shared by the tasks of all its
 * projects: managed by those who manage the group, read by the others.
 * With how many tasks carry each value, in the group's projects the user
 * sees; there is no task list across projects, so no link to them.
 */
const GroupLabels = () => {
    const { __, __p } = useI18N();
    const { group, groupId } = useCurrentGroup();
    const { projectGroups: api } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id ?? '';

    // Read again after a change here, or heard live.
    const [version, setVersion] = useState(0);
    const reload = () => setVersion((v) => v + 1);
    useGroupEvents((event) => {
        if (event.group === groupId && event.type === 'labels.changed') {
            reload();
        }
    });
    useMissedChanges(reload);

    const { data, error } = useAPIQuery(
        () => api.projectGroupsIdLabelsGet(workspaceId, groupId, true),
        [api, groupId, workspaceId, /* effect dep */ version],
        '@busypeople/app/pages/workspace/project-groups/labels',
    );
    const categories = useMemo<ILabelCategoryValues[]>(
        () => (data?.list ?? []).map((c) => ({ ...c, values: c.values ?? [] })),
        [data],
    );

    const admin = useMemo<ILabelsAdmin>(
        () => ({
            createCategory: (input) =>
                api.projectGroupsIdLabelsPost(workspaceId, groupId, input),
            createValue: (categoryId, input) =>
                api.projectGroupsIdLabelsCategoryIdValuesPost(
                    workspaceId,
                    groupId,
                    categoryId,
                    input,
                ),
            deleteCategory: (categoryId) =>
                api.projectGroupsIdLabelsCategoryIdDelete(
                    workspaceId,
                    groupId,
                    categoryId,
                ),
            deleteValue: (categoryId, valueId) =>
                api.projectGroupsIdLabelsCategoryIdValuesValueIdDelete(
                    workspaceId,
                    groupId,
                    categoryId,
                    valueId,
                ),
            updateCategory: (categoryId, patch) =>
                api.projectGroupsIdLabelsCategoryIdPatch(
                    workspaceId,
                    groupId,
                    categoryId,
                    patch,
                ),
            updateValue: (categoryId, valueId, patch) =>
                api.projectGroupsIdLabelsCategoryIdValuesValueIdPatch(
                    workspaceId,
                    groupId,
                    categoryId,
                    valueId,
                    patch,
                ),
        }),
        [api, groupId, workspaceId],
    );

    const groupCrumbs = useGroupBreadcrumb();
    useCompactPage({
        breadcrumb: groupCrumbs({ label: __p('labels', 'Labels') }),
        description: __(
            'The categories and values the tasks of all its projects are labelled with.',
        ),
        title: __p('labels', 'Labels'),
    });

    return (
        <div
            className={cn('flex', 'flex-col', 'gap-4', 'max-w-4xl', 'w-full')}
            data-slot="group-labels-page"
        >
            {error && (
                <Alert variant="destructive">
                    <AlertTitle>{__('Error')}</AlertTitle>
                    <AlertDescription>
                        {__('Failed to load the labels.')}
                    </AlertDescription>
                </Alert>
            )}
            <LabelsCard
                admin={admin}
                canManage={group.can_manage}
                categories={categories}
                reload={reload}
                scope="tasks"
            />
        </div>
    );
};

export default GroupLabels;
