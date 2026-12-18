import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import { groupPath } from '@busypeople/app/pages/workspace/project-groups/group-context';
import { useCurrentProject } from '@busypeople/app/pages/workspace/projects/project-context';
import { useProjectHref } from '@busypeople/app/pages/workspace/projects/project-tab';
import type {
    IDashboardBreadcrumbItem,
    IDashboardPage,
} from '@busypeople/ui/hooks/dashboard/context';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { getIcon } from '@busypeople/ui/lib/icon';

import { Folder, Folders, Home } from 'lucide-react';

/**
 * `useDashboardPage` for a project's pages: the slim header or the large
 * one, as last chosen for projects in this workspace.
 */
export function useProjectPage(page: IDashboardPage): void {
    useCompactPage(page);
}

/**
 * Builds the breadcrumb of a project's page: Home / Projects / its group, if
 * any / the project, then the items given (the page within the project). The project links to
 * it unless it is the last item.
 */
export function useProjectBreadcrumb(): (
    ...rest: IDashboardBreadcrumbItem[]
) => IDashboardBreadcrumbItem[] {
    const { __ } = useI18N();
    const { project } = useCurrentProject();
    const projectHref = useProjectHref();
    const icon = getIcon({ default: Folder, lucide: project.lucide_icon });
    const group = project.project_group;
    return (...rest) => [
        { href: '/', icon: Home, label: __('Home') },
        { href: '/projects', icon: Folders, label: __('Projects') },
        // Its group: a link when the user sees it, else its name only.
        ...(group
            ? [
                  group.visible && group.slug
                      ? {
                            href: groupPath(group.slug),
                            icon: getIcon({
                                default: Folders,
                                lucide: group.lucide_icon ?? undefined,
                            }),
                            label: group.name,
                        }
                      : { icon: Folders, label: group.name },
              ]
            : []),
        rest.length > 0
            ? { href: projectHref(project), icon, label: project.name }
            : { icon, label: project.name },
        ...rest,
    ];
}
