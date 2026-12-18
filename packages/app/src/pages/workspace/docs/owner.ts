/**
 * Finds the task or milestone a description document belongs to. The
 * server names a description's project, not its owner: the owner is the
 * project's task or milestone whose `description_document` it is.
 */

import { isLastPage } from '@busypeople/lib/http/content-range';

/** A task or milestone, as listed: what's needed to open it. */
interface IOwned {
    description_document?: null | string;
}

/** Where a description is shown. */
export type DescriptionOwner =
    { id: string; kind: 'milestone' } | { kind: 'task'; number: number };

/** How many tasks are read at once while looking. */
export const TASK_PAGE = 100;

/** The most tasks read while looking, a few pages. */
const MAX_TASKS = 2000;

interface IFindOwnerDeps {
    /** The project's milestones. */
    milestones: () => Promise<(IOwned & { id: string })[]>;
    /**
     * A page of the project's tasks (archived and completed ones too),
     * those whose name holds `name` when given: the answer, its headers
     * telling whether more pages follow.
     */
    tasks: (
        range: string,
        name?: string,
    ) => Promise<{
        data: { list: (IOwned & { number: number })[] };
        headers?: unknown;
        status: number;
    }>;
}

/** Reads every page of tasks, up to the limit, until the owner shows up. */
async function scanTasks(
    deps: IFindOwnerDeps,
    documentId: string,
    name?: string,
): Promise<null | number> {
    for (let start = 0; start < MAX_TASKS; start += TASK_PAGE) {
        const res = await deps.tasks(
            `items=${start}-${start + TASK_PAGE - 1}`,
            name,
        );
        const page = res.data.list;
        const owner = page.find((t) => t.description_document === documentId);
        if (owner) return owner.number;
        // No range past the last task: the server refuses it.
        if (isLastPage(res, page.length, TASK_PAGE)) return null;
    }
    return null;
}

/**
 * The owner of a description: a milestone's (few per project) or a task's,
 * looked up by the description's name first (the task's name), then among
 * every task. Null when not found.
 */
export async function findDescriptionOwner(
    deps: IFindOwnerDeps,
    documentId: string,
    profile: string,
    name: string | undefined,
): Promise<DescriptionOwner | null> {
    if (profile === 'milestone_description') {
        const milestone = (await deps.milestones()).find(
            (m) => m.description_document === documentId,
        );
        return milestone ? { id: milestone.id, kind: 'milestone' } : null;
    }
    if (profile !== 'task_description') return null;
    const named = name?.trim()
        ? await scanTasks(deps, documentId, name.trim())
        : null;
    const number = named ?? (await scanTasks(deps, documentId));
    return number === null ? null : { kind: 'task', number };
}
