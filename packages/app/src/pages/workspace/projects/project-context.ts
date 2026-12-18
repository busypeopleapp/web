import { createContext, useContext } from 'react';

import type { ProjectsProjectOutput } from '@busypeople/server/client/api';

/** The project of the current page, loaded from the URL slug. */
export interface ICurrentProject {
    /** The project, as last loaded or saved. */
    project: ProjectsProjectOutput;
    /** Shortcut to `project.id`, for API calls. */
    projectId: string;
    /**
     * Replaces the project after a change (for example after editing it),
     * so every page shows the new name and builds links with the new slug.
     */
    setProject: (project: ProjectsProjectOutput) => void;
    /** Shortcut to `project.slug`, for links. */
    slug: string;
    /**
     * Changes each time the project's task statuses change, heard live
     * (`statuses.changed`: edited, replaced or copied): the pages showing
     * statuses, tasks or boards read them again.
     */
    statusesRound: number;
}

export const CurrentProjectContext = createContext<ICurrentProject | null>(
    null,
);

/**
 * The project of the current page. Only usable under the
 * `/projects/:projectSlug` route (see `project-route.tsx`), which renders
 * its pages once the project is loaded.
 */
export function useCurrentProject(): ICurrentProject {
    const current = useContext(CurrentProjectContext);
    if (!current) {
        throw new Error('useCurrentProject used outside a project route');
    }
    return current;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Whether a URL segment is an id rather than a slug: links made before
 * slugs used ids, and are redirected to the slug URL.
 */
export function isUUID(value: string): boolean {
    return UUID.test(value);
}

/**
 * Replaces the segment at `index` of a path (0 is the first segment after
 * the leading slash), keeping the rest of the path.
 */
export function replacePathSegment(
    pathname: string,
    index: number,
    value: string,
): string {
    const parts = pathname.split('/');
    parts[index + 1] = encodeURIComponent(value);
    return parts.join('/');
}
