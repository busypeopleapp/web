import { getServiceError } from '@busypeople/lib/error/service.error';
import type { IRealtimeFrame } from '@busypeople/lib/realtime/client';

/** The group a right comes from: named even when the caller can't see it. */
export interface IRightGroup {
    id: string;
    name: string;
}

/** Where a project member's right comes from: its own list, its group. */
export interface IRightSource {
    group: IRightGroup | null;
    project: boolean;
}

/** A project member, as `GET /projects/{id}/members` gives it. */
export interface IProjectMemberSources {
    admin_via: IRightSource;
    is_admin: boolean;
    member_via: IRightSource;
}

/**
 * Whether removing the member on the project does anything: only its own
 * membership can be removed there, a membership the group gives is
 * changed in the group.
 */
export function canRemoveOnProject(member: IProjectMemberSources): boolean {
    return member.member_via.project;
}

/**
 * Whether the member stays a member once removed from the project's own
 * list: their group gives them the project too.
 */
export function keepsAccessThroughGroup(
    member: IProjectMemberSources,
): boolean {
    return member.member_via.project && member.member_via.group !== null;
}

/**
 * Whether revoking the admin on the project does anything: only its own
 * admin right can be revoked there.
 */
export function canRevokeOnProject(member: IProjectMemberSources): boolean {
    return member.is_admin && member.admin_via.project;
}

/**
 * The group a member's right comes from, for the note beside them: the
 * admin right's when an admin, else the membership's; null when the
 * project's own list gives every right they have.
 */
export function rightFromGroup(member: IProjectMemberSources): {
    /** Whether the project's own list gives that right too. */
    alsoOwn: boolean;
    group: IRightGroup;
    right: 'admin' | 'member';
} | null {
    if (member.is_admin && member.admin_via.group) {
        return {
            alsoOwn: member.admin_via.project,
            group: member.admin_via.group,
            right: 'admin',
        };
    }
    if (member.member_via.group) {
        return {
            alsoOwn: member.member_via.project,
            group: member.member_via.group,
            right: 'member',
        };
    }
    return null;
}

/**
 * A refusal to remove, on a project, a right its group gives
 * (`ProjectMemberInherited`, `ProjectAdminInherited`), with that group;
 * null for any other error.
 */
export function inheritedRefusal(
    error: unknown,
): { group: IRightGroup | null; right: 'admin' | 'member' } | null {
    const serviceError = getServiceError(error);
    const right =
        serviceError?.type === 'ProjectMemberInherited'
            ? 'member'
            : serviceError?.type === 'ProjectAdminInherited'
              ? 'admin'
              : null;
    if (!right) return null;
    const group = serviceError?.data?.group;
    return {
        group: group ? { id: group.id, name: group.name } : null,
        right,
    };
}

/**
 * The group managing a label category a project's label route refused to
 * change (`LabelCategoryManagedByGroup`): it is changed in the group's
 * labels. Null for any other error.
 */
export function labelManagedByGroup(
    error: unknown,
): { group: IRightGroup | null } | null {
    const serviceError = getServiceError(error);
    if (serviceError?.type !== 'LabelCategoryManagedByGroup') return null;
    const group = serviceError.data?.group;
    return { group: group ? { id: group.id, name: group.name } : null };
}

/**
 * The group whose statuses a project uses, given by a project status route
 * refusing a change (`TaskStatusManagedByGroup`): they are changed in the
 * group's statuses. Null for any other error.
 */
export function statusManagedByGroup(
    error: unknown,
): { group: IRightGroup | null } | null {
    const serviceError = getServiceError(error);
    if (serviceError?.type !== 'TaskStatusManagedByGroup') return null;
    const group = serviceError.data?.group;
    return { group: group ? { id: group.id, name: group.name } : null };
}

/** A label conflict stopping a move: its kind, and what it names. */
export interface IMoveConflict {
    code: string;
    /** Categories, or `category::value` for a missing value. */
    names: string[];
}

/**
 * The label conflicts of a move refused with 409 `ProjectMoveConflicts`
 * (`data.conflicts`), as a dry run lists them. Null for any other error.
 */
export function moveConflicts(error: unknown): IMoveConflict[] | null {
    const serviceError = getServiceError(error);
    if (serviceError?.type !== 'ProjectMoveConflicts') return null;
    const raw = (serviceError.data as undefined | { conflicts?: unknown })
        ?.conflicts;
    if (!Array.isArray(raw)) return [];
    return raw.flatMap((c: unknown) => {
        const { code, names } = (c ?? {}) as {
            code?: unknown;
            names?: unknown;
        };
        if (typeof code !== 'string' || !Array.isArray(names)) return [];
        return [
            {
                code,
                names: names.filter((n): n is string => typeof n === 'string'),
            },
        ];
    });
}

/** A project's group, as project outputs give it. */
export interface IProjectGroupRef {
    id: string;
    lucide_icon: null | string;
    name: string;
    slug: null | string;
    /** False: a private group the caller can't see, its name only. */
    visible: boolean;
}

/**
 * Projects split by group: each group with its projects, by group name,
 * then the projects in no group. The projects keep their order.
 */
export function groupProjects<
    T extends { project_group: IProjectGroupRef | null },
>(
    projects: T[],
    locale?: string,
): {
    groups: { group: IProjectGroupRef; projects: T[] }[];
    ungrouped: T[];
} {
    const byGroup = new Map<
        string,
        { group: IProjectGroupRef; projects: T[] }
    >();
    const ungrouped: T[] = [];
    for (const project of projects) {
        const group = project.project_group;
        if (!group) {
            ungrouped.push(project);
            continue;
        }
        const entry = byGroup.get(group.id);
        if (entry) entry.projects.push(project);
        else byGroup.set(group.id, { group, projects: [project] });
    }
    const groups = [...byGroup.values()].sort((a, b) =>
        a.group.name.localeCompare(b.group.name, locale),
    );
    return { groups, ungrouped };
}

/** What orders a project in the menu, as `GET /projects/my` gives it. */
export interface IProjectActivity {
    /** Last activity (RFC 3339). */
    active_at?: string;
    /** Whether it is one of the user's favorites. */
    favorite?: boolean;
    id: string;
}

/**
 * The projects the menu shows for one group (or for those in none): every
 * favorite, then the others up to `limit` rows in all, each by last activity,
 * newest first. `more` tells whether some are left out. Projects without a
 * known activity come last, in the order given.
 */
export function menuProjects<T extends IProjectActivity>(
    projects: T[],
    limit: number,
): { more: boolean; projects: T[] } {
    const activity = (project: T) =>
        Date.parse(project.active_at ?? '') || Number.NEGATIVE_INFINITY;
    const sorted = projects
        .map((project) => ({ at: activity(project), project }))
        // Not a subtraction: two unknown activities would give NaN.
        .sort((a, b) => (a.at === b.at ? 0 : a.at > b.at ? -1 : 1))
        .map(({ project }) => project);
    const favorites = sorted.filter((p) => p.favorite);
    const others = sorted.filter((p) => !p.favorite);
    const shown = [
        ...favorites,
        ...others.slice(0, Math.max(0, limit - favorites.length)),
    ];
    return { more: shown.length < projects.length, projects: shown };
}

/**
 * Projects by name, for the lists to pick one from: `GET /projects/my` gives
 * them by favorite and last activity.
 */
export function projectsByName<T extends { name: string }>(
    projects: T[],
    locale?: string,
): T[] {
    return [...projects].sort((a, b) => a.name.localeCompare(b.name, locale));
}

/**
 * Whether the server refused a favorite because the user already has the
 * most it allows in the project's group, or among the projects in none.
 */
export function isFavoritesLimitReached(error: unknown): boolean {
    return getServiceError(error)?.type === 'ProjectFavoritesLimitReached';
}

/**
 * Whether a frame tells that the user starred or unstarred a project of this
 * workspace, maybe in another tab: sent to their own sockets.
 */
export function isProjectsFavoritesChanged(
    frame: Pick<IRealtimeFrame, 'type' | 'workspace'>,
    workspaceId: string,
): boolean {
    return (
        frame.type === 'projects.favorites.changed' &&
        frame.workspace === workspaceId
    );
}

/**
 * A `projects.access.changed` frame of this workspace, sent to the user's
 * own sockets: the projects they gained and lost (a group's membership
 * changed, a group deleted…). Null when the frame is not one.
 */
export function parseProjectsAccessChanged(
    frame: Pick<IRealtimeFrame, 'data' | 'type' | 'workspace'>,
    workspaceId: string,
): { gained: string[]; lost: string[] } | null {
    if (
        frame.type !== 'projects.access.changed' ||
        frame.workspace !== workspaceId
    ) {
        return null;
    }
    const data = frame.data as undefined | { gained?: unknown; lost?: unknown };
    const ids = (value: unknown) =>
        Array.isArray(value)
            ? value.filter((id): id is string => typeof id === 'string')
            : [];
    return { gained: ids(data?.gained), lost: ids(data?.lost) };
}

/** A project group a project moves into, as the group outputs give it. */
export interface IMoveTarget {
    my_role: string;
}

/**
 * Whether the caller may move a project into a group, or out of its group
 * with a null target, as the server checks it: a workspace admin always;
 * otherwise an admin of the project who is also an admin of its current
 * group, if any (`can_remove_from_group`), and of the target, if any.
 */
export function canMoveInto(
    project: {
        can_remove_from_group?: boolean | null;
        project_group: IProjectGroupRef | null;
    },
    target: IMoveTarget | null,
    caller: { projectAdmin: boolean; workspaceAdmin: boolean },
): boolean {
    if (caller.workspaceAdmin) return true;
    return (
        caller.projectAdmin &&
        (project.project_group === null || !!project.can_remove_from_group) &&
        (target === null || target.my_role === 'admin')
    );
}

/** A group named in a move's activity, with its name at the time. */
export interface IMovedGroup {
    id: string;
    name: string;
}

/**
 * What became of a project's task statuses, as a move's or a switch's
 * activity records it: `copied`, it keeps a copy of its group's as its
 * own; `replaced`, its statuses went (`removed`, by name), `tasksReset`
 * tasks back to todo and `boardsReset` boards showing every status.
 */
export interface IStatusesChange {
    boardsReset: number;
    kind: 'copied' | 'replaced';
    removed: string[];
    tasksReset: number;
}

/** A move's activity, from its details (see {@link parseGroupMove}). */
export interface IGroupMove {
    from: IMovedGroup | null;
    /**
     * The categories of the group left the project used: matched to the
     * target's of the same name, or copied into the project, by name.
     */
    labels: { copied: string[]; matched: string[] };
    /** The move out of a deleted group, rather than by someone. */
    reason: 'group_deleted' | null;
    /** Null when its statuses were left alone. */
    statuses: IStatusesChange | null;
    to: IMovedGroup | null;
}

function parseDetails(details: null | string | undefined): null | object {
    if (!details) return null;
    let raw: unknown;
    try {
        raw = JSON.parse(details);
    } catch {
        return null;
    }
    return raw && typeof raw === 'object' ? raw : null;
}

function movedGroup(value: unknown): IMovedGroup | null {
    if (!value || typeof value !== 'object') return null;
    const { id, name } = value as { id?: unknown; name?: unknown };
    return typeof id === 'string' && typeof name === 'string'
        ? { id, name }
        : null;
}

function names(value: unknown): string[] {
    return Array.isArray(value)
        ? value.filter((n): n is string => typeof n === 'string')
        : [];
}

function statusesChange(value: unknown): IStatusesChange | null {
    if (!value || typeof value !== 'object') return null;
    const { boards_reset, kind, removed, tasks_reset } = value as {
        boards_reset?: unknown;
        kind?: unknown;
        removed?: unknown;
        tasks_reset?: unknown;
    };
    if (kind !== 'copied' && kind !== 'replaced') return null;
    const count = (n: unknown) =>
        typeof n === 'number' && Number.isInteger(n) && n > 0 ? n : 0;
    return {
        boardsReset: count(boards_reset),
        kind,
        removed: names(removed),
        tasksReset: count(tasks_reset),
    };
}

/**
 * A move's activity (subject `project_group`, action `update`), from its
 * `details` JSON: `{from, to, labels, statuses, reason}`, each group or
 * `statuses` null. Older moves recorded `{from, to}` only. Null when the
 * details are not a move's, or when both sides are empty.
 */
export function parseGroupMove(
    details: null | string | undefined,
): IGroupMove | null {
    const raw = parseDetails(details);
    if (!raw) return null;
    const { from, labels, reason, statuses, to } = raw as {
        from?: unknown;
        labels?: { copied?: unknown; matched?: unknown };
        reason?: unknown;
        statuses?: unknown;
        to?: unknown;
    };
    const move: IGroupMove = {
        from: movedGroup(from),
        labels: {
            copied: names(labels?.copied),
            matched: names(labels?.matched),
        },
        reason: reason === 'group_deleted' ? reason : null,
        statuses: statusesChange(statuses),
        to: movedGroup(to),
    };
    return move.from || move.to ? move : null;
}

/** An inheritance switch's activity (see {@link parseStatusesSwitch}). */
export interface IStatusesSwitch {
    /** The project's group, named as it was then. */
    group: IMovedGroup | null;
    /** Null when nothing changed. */
    statuses: IStatusesChange | null;
    /** `inherit`: to its group's statuses; `own`: to its own. */
    switch: 'inherit' | 'own';
}

/**
 * An inheritance switch's activity (subject `project_group`, action
 * `update`), from its `details` JSON: `{switch, group, statuses}`. Null
 * when the details are not a switch's.
 */
export function parseStatusesSwitch(
    details: null | string | undefined,
): IStatusesSwitch | null {
    const raw = parseDetails(details);
    if (!raw) return null;
    const {
        group,
        statuses,
        switch: kind,
    } = raw as { group?: unknown; statuses?: unknown; switch?: unknown };
    if (kind !== 'inherit' && kind !== 'own') return null;
    return {
        group: movedGroup(group),
        statuses: statusesChange(statuses),
        switch: kind,
    };
}

/**
 * A `project.moved` event of this workspace (a `project.event` frame whose
 * `data` is `{type, project, data: {from, to}}`): the project and the
 * groups it left and joined, null for none. Null when the frame is not one.
 */
export function parseProjectMoved(
    frame: Pick<IRealtimeFrame, 'data' | 'type' | 'workspace'>,
    workspaceId: string,
): { from: null | string; project: string; to: null | string } | null {
    if (frame.type !== 'project.event' || frame.workspace !== workspaceId) {
        return null;
    }
    const data = frame.data as
        | undefined
        | {
              data?: { from?: unknown; to?: unknown };
              project?: unknown;
              type?: unknown;
          };
    if (data?.type !== 'project.moved' || typeof data.project !== 'string') {
        return null;
    }
    const id = (value: unknown) => (typeof value === 'string' ? value : null);
    return {
        from: id(data.data?.from),
        project: data.project,
        to: id(data.data?.to),
    };
}
