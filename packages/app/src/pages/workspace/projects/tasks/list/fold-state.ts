/** Where the unfolded parents of a project's list are kept, on this browser. */
const keyOf = (projectId: string) => `busypeople-tasks-unfolded:${projectId}`;

/** How many unfolded parents are kept per project, the latest ones. */
export const UNFOLDED_KEPT = 200;

/** The parents left unfolded in a project's list, on this browser. */
export function loadUnfolded(projectId: string): string[] {
    if (!projectId) return [];
    try {
        const value = JSON.parse(
            localStorage.getItem(keyOf(projectId)) ?? '[]',
        ) as unknown;
        return Array.isArray(value)
            ? value.filter((v): v is string => typeof v === 'string')
            : [];
    } catch {
        return [];
    }
}

/** Keeps the parents unfolded in a project's list (none: forgotten). */
export function saveUnfolded(projectId: string, ids: Iterable<string>) {
    if (!projectId) return;
    const list = Array.from(ids).slice(-UNFOLDED_KEPT);
    try {
        if (list.length === 0) localStorage.removeItem(keyOf(projectId));
        else localStorage.setItem(keyOf(projectId), JSON.stringify(list));
    } catch {
        // Kept for this page only.
    }
}
