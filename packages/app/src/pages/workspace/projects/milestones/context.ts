import { createContext, useContext } from 'react';

import type { ProjectsMilestoneOutput } from '@busypeople/server/client/api';

export type Milestone = ProjectsMilestoneOutput;

/** The milestones of the current project, shared by its pages. */
export interface IProjectMilestones {
    /** Milestone by id. */
    byId: Map<string, Milestone>;
    /** Milestones are turned on for the project. */
    enabled: boolean;
    /** The list has loaded (always true when milestones are off). */
    loaded: boolean;
    /**
     * The project's milestones, open first, then by due date, then by name
     * (the server's order). Empty when milestones are off.
     */
    milestones: Milestone[];
    /** Loads the list again, after a milestone is created, changed or deleted. */
    reload: () => void;
}

export const ProjectMilestonesContext =
    createContext<IProjectMilestones | null>(null);

/**
 * The milestones of the current project. Only usable under the project
 * route, which loads them (see `MilestonesProvider`).
 */
export function useProjectMilestones(): IProjectMilestones {
    const current = useContext(ProjectMilestonesContext);
    if (!current) {
        throw new Error('useProjectMilestones used outside a project route');
    }
    return current;
}
