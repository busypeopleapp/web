import { createContext, useContext } from 'react';

import type { ILabelCategoryValues } from '@busypeople/lib/labels/types';

/** The label categories of the current project, shared by its pages. */
export interface IProjectLabels {
    /** Its categories by priority then name, each with its values by position. */
    categories: ILabelCategoryValues[];
    /** The list has loaded. */
    loaded: boolean;
    /** Loads the list again, after a category or value changed. */
    reload: () => void;
}

export const ProjectLabelsContext = createContext<IProjectLabels | null>(null);

/**
 * The label categories of the current project. Only usable under the
 * project route, which loads them (see `LabelsProvider`).
 */
export function useProjectLabels(): IProjectLabels {
    const current = useContext(ProjectLabelsContext);
    if (!current) {
        throw new Error('useProjectLabels used outside a project route');
    }
    return current;
}
