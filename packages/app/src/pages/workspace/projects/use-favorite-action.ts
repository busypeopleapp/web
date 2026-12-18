import { useRef } from 'react';

import { useMyProjects } from '@busypeople/app/layouts/my-projects-context';
import { QUIET_ACTION } from '@busypeople/app/layouts/use-compact-page';
import { useCurrentProject } from '@busypeople/app/pages/workspace/projects/project-context';
import { StarredIcon } from '@busypeople/app/pages/workspace/projects/starred-icon';
import { describeError } from '@busypeople/lib/error/describe';
import { isFavoritesLimitReached } from '@busypeople/lib/projects/groups';
import useAPI from '@busypeople/ui/hooks/api/use';
import type { IDashboardAction } from '@busypeople/ui/hooks/dashboard/context';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';

import { Star } from 'lucide-react';
import { toast } from 'sonner';

/**
 * The star in the header of the current project: adds it to the user's
 * favorites, shown first in the menu, or removes it. Null where the server
 * refuses it: not a member of the project (a workspace admin looking),
 * project archived, workspace read-only.
 */
export function useFavoriteAction(): IDashboardAction | null {
    const { __ } = useI18N();
    const { projects: api } = useAPI();
    const { workspace } = useWorkspace();
    const { readOnly } = useWorkspaceState();
    const { getLogger } = useLogger();
    const { project, projectId } = useCurrentProject();
    const { projects, setFavorite } = useMyProjects();
    const saving = useRef(false);

    const mine = projects.find((p) => p.id === projectId);
    if (!workspace || !mine || project.archived_at || readOnly) return null;
    const starred = mine.favorite;

    const toggle = async () => {
        if (saving.current) return;
        saving.current = true;
        try {
            await (starred
                ? api.projectsIdFavoriteDelete(workspace.id, projectId)
                : api.projectsIdFavoritePut(workspace.id, projectId));
            setFavorite(projectId, !starred);
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/workspace/projects/use-favorite-action',
            ).debug('favorite not changed', {
                projectId,
                ...describeError(err),
            });
            toast.error(
                isFavoritesLimitReached(err)
                    ? __('You can have up to 5 favorite projects per group.')
                    : starred
                      ? __(
                            'The project could not be removed from your favorites.',
                        )
                      : __('The project could not be added to your favorites.'),
            );
        } finally {
            saving.current = false;
        }
    };

    return {
        className: QUIET_ACTION,
        icon: starred ? StarredIcon : Star,
        id: 'favorite',
        label: starred ? __('Remove from favorites') : __('Add to favorites'),
        onClick: () => void toggle(),
    };
}
