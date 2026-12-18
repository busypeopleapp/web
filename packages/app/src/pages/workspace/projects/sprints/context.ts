import { createContext, useContext } from 'react';

import type { ISprintSettings, Weekday } from '@busypeople/lib/time/sprints';
import type { ProjectsSprintOutput } from '@busypeople/server/client/api';

export type Sprint = ProjectsSprintOutput;

/** Sprint settings of a project, when sprints are on. */
export interface IProjectSprintSettings extends ISprintSettings {
    startDay: Weekday;
}

/** The sprints of the current project, shared by its pages. */
export interface IProjectSprints {
    /** The current sprint, once the list has loaded. */
    current: Sprint | undefined;
    /** Number of the current sprint (from the project, so always known). */
    currentNumber: number;
    /** Sprints are turned on for the project. */
    enabled: boolean;
    /** The list has loaded (always true when sprints are off). */
    loaded: boolean;
    /**
     * Loads the sprints again, after a change to their tasks (their counts
     * change). With `project`, also reloads the project, after a sprint was
     * closed (its current sprint changed).
     */
    reload: (options?: { project?: boolean }) => void;
    /** Sprint settings; null when sprints are off. */
    settings: IProjectSprintSettings | null;
    /**
     * Every sprint up to the current one, then the next few, oldest first.
     * Empty when sprints are off.
     */
    sprints: Sprint[];
    /** The current sprint and the next few: those a task can be put in. */
    upcoming: Sprint[];
}

export const ProjectSprintsContext = createContext<IProjectSprints | null>(
    null,
);

/**
 * The sprints of the current project. Only usable under the project route,
 * which loads them (see `SprintsProvider`).
 */
export function useProjectSprints(): IProjectSprints {
    const current = useContext(ProjectSprintsContext);
    if (!current) {
        throw new Error('useProjectSprints used outside a project route');
    }
    return current;
}
