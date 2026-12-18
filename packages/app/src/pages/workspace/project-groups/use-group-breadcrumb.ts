import {
    groupPath,
    useCurrentGroup,
} from '@busypeople/app/pages/workspace/project-groups/group-context';
import type { IDashboardBreadcrumbItem } from '@busypeople/ui/hooks/dashboard/context';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { getIcon } from '@busypeople/ui/lib/icon';

import { Folders, FolderTree, Home } from 'lucide-react';

/** The groups' crumbs: Home / Project groups, as the list's link. */
export function useGroupsBreadcrumb(): IDashboardBreadcrumbItem[] {
    const { __ } = useI18N();
    return [
        { href: '/', icon: Home, label: __('Home') },
        {
            href: '/project-groups',
            icon: FolderTree,
            label: __('Project groups'),
        },
    ];
}

/**
 * Builds the breadcrumb of a project group's page: Home / Project groups /
 * the group, then the items given (the page within the group). The group
 * links to it unless it is the last item.
 */
export function useGroupBreadcrumb(): (
    ...rest: IDashboardBreadcrumbItem[]
) => IDashboardBreadcrumbItem[] {
    const groups = useGroupsBreadcrumb();
    const { group, slug } = useCurrentGroup();
    const icon = getIcon({ default: Folders, lucide: group.lucide_icon });
    return (...rest) => [
        ...groups,
        rest.length > 0
            ? { href: groupPath(slug), icon, label: group.name }
            : { icon, label: group.name },
        ...rest,
    ];
}
