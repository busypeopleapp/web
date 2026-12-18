import { createContext, useContext } from 'react';

import type { ProjectsMyProjectOutput } from '@busypeople/server/client/api';

/** The user's projects, as the menu shows them. */
export interface IMyProjects {
    /** The projects the user is a member of, kept up to date. */
    projects: ProjectsMyProjectOutput[];
    /**
     * Shows a project as starred or not at once, once the server saved it,
     * then reads the projects again.
     */
    setFavorite: (id: string, favorite: boolean) => void;
}

export const MyProjectsContext = createContext<IMyProjects>({
    projects: [],
    setFavorite: () => undefined,
});

/** The projects the user is a member of, loaded by the dashboard. */
export function useMyProjects(): IMyProjects {
    return useContext(MyProjectsContext);
}
