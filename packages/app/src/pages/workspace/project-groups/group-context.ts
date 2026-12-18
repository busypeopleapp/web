import { createContext, useContext } from 'react';

import type {
    ProjectgroupsProjectGroupOutput,
    ProjectgroupsProjectGroupWithProjectsOutput,
} from '@busypeople/server/client/api';

/** The project group of the current page, loaded from the URL slug. */
export interface ICurrentGroup {
    /** The group with its active projects, as last loaded or saved. */
    group: ProjectgroupsProjectGroupWithProjectsOutput;
    /** Shortcut to `group.id`, for API calls. */
    groupId: string;
    /** Reads the group again, its counts and projects. */
    reload: () => void;
    /**
     * Changes each time the group is read again (a change heard live, a
     * member added…): the pages listing its members or its archived
     * projects read them again too.
     */
    round: number;
    /**
     * Replaces the group after saving it (its projects kept, the API does
     * not return them), so every page shows the new name and builds links
     * with the new slug.
     */
    setGroup: (group: ProjectgroupsProjectGroupOutput) => void;
    /** Shortcut to `group.slug`, for links. */
    slug: string;
}

export const CurrentGroupContext = createContext<ICurrentGroup | null>(null);

/**
 * The project group of the current page. Only usable under the
 * `/project-groups/:groupSlug` route (see `group-route.tsx`), which renders
 * its pages once the group is loaded.
 */
export function useCurrentGroup(): ICurrentGroup {
    const current = useContext(CurrentGroupContext);
    if (!current) {
        throw new Error('useCurrentGroup used outside a project group route');
    }
    return current;
}

/** The path of a group's page: its projects, or `members`, `admin`. */
export function groupPath(slug: string, path = ''): string {
    const base = `/project-groups/${encodeURIComponent(slug)}`;
    return path ? `${base}/${path}` : base;
}
