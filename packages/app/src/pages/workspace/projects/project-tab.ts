import { useCallback } from 'react';

import useStorage from '@busypeople/ui/hooks/storage/use';

/**
 * Tabs of the project page: the overview, its tasks, its calendar (when
 * calendars are on), the general board, or a custom board
 * (`board:<board slug>`).
 */
export type ProjectTab =
    'calendar' | 'kanban' | 'overview' | 'tasks' | `board:${string}`;

/** The tabs with a path of their own, `/projects/<slug>/<tab>`. */
const PATH_TABS = new Set(['calendar', 'kanban', 'tasks']);

/** Tab of a custom board, from its slug. */
export function boardTab(boardSlug: string): ProjectTab {
    return `board:${boardSlug}`;
}

/** The board slug of a custom board tab, or null for another tab. */
export function boardOfTab(tab: ProjectTab): string | null {
    return tab.startsWith('board:') ? tab.slice('board:'.length) : null;
}

/** Reads a stored tab; anything unknown is the overview. */
export function parseProjectTab(value: unknown): ProjectTab {
    if (typeof value === 'string' && PATH_TABS.has(value)) {
        return value as ProjectTab;
    }
    if (
        typeof value === 'string' &&
        value.startsWith('board:') &&
        value.length > 'board:'.length
    ) {
        return value as ProjectTab;
    }
    return 'overview';
}

/**
 * Local storage key of the last opened tab of a project. Keyed by id, which
 * never changes, unlike the slug.
 */
const tabStorageKey = (projectId: string) => `project.tab.${projectId}`;

/** Local storage key of the board last opened in a project. */
const boardStorageKey = (projectId: string) => `project.board.${projectId}`;

/** URL of a project page: `/projects/<slug>`, then `path` if given. */
export function projectPath(projectSlug: string, path = ''): string {
    const base = `/projects/${encodeURIComponent(projectSlug)}`;
    return path ? `${base}/${path}` : base;
}

/**
 * URL of a task page, from the task's number (unique in the workspace, the
 * one shown as `#12345`).
 */
export function taskPath(projectSlug: string, taskNumber: number): string {
    return projectPath(projectSlug, `tasks/${taskNumber}`);
}

/**
 * Short URL of a task, from its number alone: it finds the task's project
 * and redirects to the task page. Handy to share or type `#12345`.
 */
export function taskShortPath(taskNumber: number): string {
    return `/tasks/${taskNumber}`;
}

/** URL of a project page tab. */
export function projectTabHref(projectSlug: string, tab: ProjectTab): string {
    if (PATH_TABS.has(tab)) {
        return projectPath(projectSlug, tab);
    }
    const board = boardOfTab(tab);
    return board
        ? projectPath(projectSlug, `boards/${encodeURIComponent(board)}`)
        : projectPath(projectSlug);
}

/** What links to a project need: its id (saved tab) and slug (URL). */
export type ProjectLinkTarget = { id: string; slug: string };

/**
 * Returns a function giving the URL of a project page, on the tab last
 * opened for that project. Use it for every link to a project (breadcrumbs,
 * sidebar, project list…) so the project opens directly on that tab, without
 * a redirect. A board that no longer exists sends back to the general board
 * (see the board page).
 */
export function useProjectHref(): (project: ProjectLinkTarget) => string {
    const store = useStorage();
    return useCallback(
        (project: ProjectLinkTarget) =>
            projectTabHref(
                project.slug,
                parseProjectTab(store.get(tabStorageKey(project.id))),
            ),
        [store],
    );
}

/**
 * Returns a function saving the last opened tab of a project.
 */
export function useSaveProjectTab(): (
    projectId: string,
    tab: ProjectTab,
) => void {
    const store = useStorage();
    return useCallback(
        (projectId: string, tab: ProjectTab) =>
            store.set(tabStorageKey(projectId), tab, null),
        [store],
    );
}

/**
 * The board last opened in a project (the general one, or a custom board's
 * tab), and a function remembering a new one: the Kanban tab opens it.
 */
export function useLastProjectBoard(projectId: string): {
    last: ProjectTab;
    save: (tab: ProjectTab) => void;
} {
    const store = useStorage();
    const stored = parseProjectTab(store.get(boardStorageKey(projectId)));
    return {
        last: stored === 'kanban' || boardOfTab(stored) ? stored : 'kanban',
        save: useCallback(
            (tab: ProjectTab) =>
                store.set(boardStorageKey(projectId), tab, null),
            [projectId, store],
        ),
    };
}
