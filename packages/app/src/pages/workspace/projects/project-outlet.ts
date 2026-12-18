import { useOutletContext } from 'react-router';

import type { ProjectsProjectOutput } from '@busypeople/server/client/api';

/**
 * What the project page layout (`home.tsx`) passes to its tab pages.
 */
export interface IProjectOutletContext {
    /** The user is a project or workspace admin. */
    canAdmin: boolean;
    /** The user can edit the project's tasks: an admin or a project member. */
    canEditTasks: boolean;
    /**
     * The project, or null while it is loading or if loading failed.
     */
    project: ProjectsProjectOutput | null;
    /** Reloads the board tabs, after a board is created, changed or deleted. */
    reloadBoards: () => void;
}

/**
 * Returns the project loaded by the project page layout, for its tab pages.
 */
export const useProjectOutlet = () => useOutletContext<IProjectOutletContext>();
