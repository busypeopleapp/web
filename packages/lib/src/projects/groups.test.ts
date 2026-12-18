import {
    canMoveInto,
    canRemoveOnProject,
    canRevokeOnProject,
    groupProjects,
    inheritedRefusal,
    isFavoritesLimitReached,
    isProjectsFavoritesChanged,
    type IRightSource,
    keepsAccessThroughGroup,
    labelManagedByGroup,
    menuProjects,
    moveConflicts,
    parseGroupMove,
    parseProjectMoved,
    parseProjectsAccessChanged,
    parseStatusesSwitch,
    projectsByName,
    rightFromGroup,
    statusManagedByGroup,
} from '@busypeople/lib/projects/groups';

import { describe, it } from 'vitest';

const GROUP = { id: 'g1', name: 'Clients' };

type Via = IRightSource;
const none: Via = { group: null, project: false };

const member = (memberVia: Via, adminVia: Via = none) => ({
    admin_via: adminVia,
    is_admin: adminVia.project || adminVia.group !== null,
    member_via: memberVia,
});

const refusal = (type: string, data?: unknown) => ({
    isAxiosError: true,
    response: { data: { data, message: 'no', type }, status: 409 },
});

const ref = (id: string, name: string, visible = true) => ({
    id,
    lucide_icon: null,
    name,
    slug: visible ? id : null,
    visible,
});

describe.concurrent('@busypeople/lib/projects/groups', () => {
    it.concurrent('tells what removing on the project does', ({ expect }) => {
        const own = member({ group: null, project: true });
        const inherited = member({ group: GROUP, project: false });
        const both = member({ group: GROUP, project: true });
        expect(canRemoveOnProject(own)).toBe(true);
        expect(keepsAccessThroughGroup(own)).toBe(false);
        expect(canRemoveOnProject(inherited)).toBe(false);
        expect(canRemoveOnProject(both)).toBe(true);
        expect(keepsAccessThroughGroup(both)).toBe(true);
    });

    it.concurrent('tells what revoking on the project does', ({ expect }) => {
        const via = { group: GROUP, project: true };
        expect(
            canRevokeOnProject(member(via, { group: null, project: true })),
        ).toBe(true);
        expect(
            canRevokeOnProject(member(via, { group: GROUP, project: false })),
        ).toBe(false);
        expect(canRevokeOnProject(member(via))).toBe(false);
    });

    it.concurrent('names the group a right comes from', ({ expect }) => {
        expect(rightFromGroup(member({ group: null, project: true }))).toBe(
            null,
        );
        expect(rightFromGroup(member({ group: GROUP, project: true }))).toEqual(
            { alsoOwn: true, group: GROUP, right: 'member' },
        );
        // An admin: the admin right's source first.
        expect(
            rightFromGroup(
                member(
                    { group: GROUP, project: false },
                    { group: GROUP, project: false },
                ),
            ),
        ).toEqual({ alsoOwn: false, group: GROUP, right: 'admin' });
        expect(
            rightFromGroup(
                member(
                    { group: GROUP, project: true },
                    { group: null, project: true },
                ),
            ),
        ).toEqual({ alsoOwn: true, group: GROUP, right: 'member' });
    });

    it.concurrent('reads an inherited right refusal', ({ expect }) => {
        expect(
            inheritedRefusal(
                refusal('ProjectMemberInherited', { group: GROUP }),
            ),
        ).toEqual({ group: GROUP, right: 'member' });
        expect(inheritedRefusal(refusal('ProjectAdminInherited'))).toEqual({
            group: null,
            right: 'admin',
        });
        expect(inheritedRefusal(refusal('Conflict'))).toBeNull();
        expect(inheritedRefusal(new Error('network'))).toBeNull();
    });

    it.concurrent(
        'reads a label category managed by the group',
        ({ expect }) => {
            const managed = (data?: unknown) => ({
                isAxiosError: true,
                response: {
                    data: {
                        data,
                        message: 'no',
                        type: 'LabelCategoryManagedByGroup',
                    },
                    status: 403,
                },
            });
            expect(labelManagedByGroup(managed({ group: GROUP }))).toEqual({
                group: GROUP,
            });
            expect(labelManagedByGroup(managed())).toEqual({ group: null });
            expect(labelManagedByGroup(refusal('Forbidden'))).toBeNull();
        },
    );

    it.concurrent(
        "reads the group managing a project's statuses",
        ({ expect }) => {
            const managed = (data?: unknown) => ({
                isAxiosError: true,
                response: {
                    data: {
                        data,
                        message: 'no',
                        type: 'TaskStatusManagedByGroup',
                    },
                    status: 403,
                },
            });
            expect(statusManagedByGroup(managed({ group: GROUP }))).toEqual({
                group: GROUP,
            });
            expect(statusManagedByGroup(managed())).toEqual({ group: null });
            expect(statusManagedByGroup(refusal('Forbidden'))).toBeNull();
        },
    );

    it.concurrent('splits projects by group', ({ expect }) => {
        const zeta = ref('g2', 'Zeta');
        const alpha = ref('g1', 'Alpha', false);
        const projects = [
            { id: 'p1', project_group: zeta },
            { id: 'p2', project_group: null },
            { id: 'p3', project_group: alpha },
            { id: 'p4', project_group: zeta },
        ];
        const { groups, ungrouped } = groupProjects(projects);
        expect(
            groups.map((g) => [g.group.name, g.projects.map((p) => p.id)]),
        ).toEqual([
            ['Alpha', ['p3']],
            ['Zeta', ['p1', 'p4']],
        ]);
        expect(ungrouped.map((p) => p.id)).toEqual(['p2']);
    });

    describe.concurrent('menuProjects', () => {
        // `p1` is the least recently active, `p9` the most.
        const project = (n: number, favorite = false) => ({
            active_at: `2026-12-0${n}T10:00:00Z`,
            favorite,
            id: `p${n}`,
        });
        const menu = (...projects: ReturnType<typeof project>[]) => {
            const { more, projects: shown } = menuProjects(projects, 3);
            return { ids: shown.map((p) => p.id), more };
        };

        it.concurrent('shows the latest without favorites', ({ expect }) => {
            expect(
                menu(project(2), project(4), project(1), project(3)),
            ).toEqual({ ids: ['p4', 'p3', 'p2'], more: true });
            expect(menu(project(1), project(2))).toEqual({
                ids: ['p2', 'p1'],
                more: false,
            });
            expect(menu()).toEqual({ ids: [], more: false });
        });

        it.concurrent('fills up after 2 favorites', ({ expect }) => {
            expect(
                menu(
                    project(1, true),
                    project(5),
                    project(2, true),
                    project(4),
                ),
            ).toEqual({ ids: ['p2', 'p1', 'p5'], more: true });
        });

        it.concurrent('shows every favorite, over the limit', ({ expect }) => {
            const favorites = [1, 2, 3, 4, 5].map((n) => project(n, true));
            expect(menu(...favorites, project(9))).toEqual({
                ids: ['p5', 'p4', 'p3', 'p2', 'p1'],
                more: true,
            });
            // One moved into a full group: six, none left out.
            expect(menu(...favorites, project(6, true))).toEqual({
                ids: ['p6', 'p5', 'p4', 'p3', 'p2', 'p1'],
                more: false,
            });
        });

        it.concurrent('compares times, not their texts', ({ expect }) => {
            const at = (id: string, active_at?: string) => ({ active_at, id });
            const { projects } = menuProjects(
                [
                    at('unknown-1'),
                    at('older', '2026-12-16T10:00:00+02:00'),
                    at('unknown-2'),
                    at('newer', '2026-12-16T09:00:00.5Z'),
                ],
                4,
            );
            expect(projects.map((p) => p.id)).toEqual([
                'newer',
                'older',
                'unknown-1',
                'unknown-2',
            ]);
        });
    });

    it.concurrent('sorts projects by name', ({ expect }) => {
        const projects = [{ name: 'Zoo' }, { name: 'Été' }, { name: 'app' }];
        expect(projectsByName(projects, 'fr').map((p) => p.name)).toEqual([
            'app',
            'Été',
            'Zoo',
        ]);
        expect(projects[0]?.name).toBe('Zoo');
    });

    it.concurrent('tells a refused favorite from the limit', ({ expect }) => {
        const type = 'ProjectFavoritesLimitReached';
        expect(isFavoritesLimitReached(refusal(type))).toBe(true);
        expect(isFavoritesLimitReached(refusal('ProjectArchived'))).toBe(false);
        expect(isFavoritesLimitReached(new Error('offline'))).toBe(false);
    });

    it.concurrent('reads a favorites change', ({ expect }) => {
        const type = 'projects.favorites.changed';
        const changed = (frame: { type: string; workspace: string }) =>
            isProjectsFavoritesChanged(frame, 'w1');
        expect(changed({ type, workspace: 'w1' })).toBe(true);
        expect(changed({ type, workspace: 'w2' })).toBe(false);
        expect(changed({ type: 'project.event', workspace: 'w1' })).toBe(false);
    });

    it.concurrent('reads an access change', ({ expect }) => {
        const frame = (data: unknown, workspace = 'w1') => ({
            data,
            type: 'projects.access.changed',
            workspace,
        });
        expect(
            parseProjectsAccessChanged(
                frame({ gained: ['p1'], lost: ['p2', 3] }),
                'w1',
            ),
        ).toEqual({ gained: ['p1'], lost: ['p2'] });
        expect(parseProjectsAccessChanged(frame({}), 'w1')).toEqual({
            gained: [],
            lost: [],
        });
        expect(
            parseProjectsAccessChanged(frame({ gained: [] }, 'w2'), 'w1'),
        ).toBeNull();
        expect(
            parseProjectsAccessChanged(
                { data: {}, type: 'project.event', workspace: 'w1' },
                'w1',
            ),
        ).toBeNull();
    });

    it.concurrent('tells who may move a project', ({ expect }) => {
        const grouped = (canRemove: boolean) => ({
            can_remove_from_group: canRemove,
            project_group: ref('g1', 'Clients'),
        });
        const loose = { project_group: null };
        const admin = { my_role: 'admin' };
        const plain = { my_role: 'member' };
        const projectAdmin = { projectAdmin: true, workspaceAdmin: false };
        const nobody = { projectAdmin: false, workspaceAdmin: false };
        const workspaceAdmin = { projectAdmin: false, workspaceAdmin: true };

        expect(canMoveInto(grouped(false), plain, workspaceAdmin)).toBe(true);
        expect(canMoveInto(loose, admin, nobody)).toBe(false);
        expect(canMoveInto(loose, admin, projectAdmin)).toBe(true);
        expect(canMoveInto(loose, plain, projectAdmin)).toBe(false);
        expect(canMoveInto(grouped(true), null, projectAdmin)).toBe(true);
        expect(canMoveInto(grouped(false), null, projectAdmin)).toBe(false);
        expect(canMoveInto(grouped(false), admin, projectAdmin)).toBe(false);
    });

    it.concurrent("reads a move's activity details", ({ expect }) => {
        const a = { id: 'g1', name: 'Clients' };
        const b = { id: 'g2', name: 'Internal' };
        const bare = {
            labels: { copied: [], matched: [] },
            reason: null,
            statuses: null,
        };
        // Recorded before labels and statuses were.
        expect(parseGroupMove(JSON.stringify({ from: a, to: b }))).toEqual({
            ...bare,
            from: a,
            to: b,
        });
        expect(parseGroupMove(JSON.stringify({ from: null, to: b }))).toEqual({
            ...bare,
            from: null,
            to: b,
        });
        expect(
            parseGroupMove(
                JSON.stringify({
                    from: a,
                    labels: { copied: ['Size'], matched: ['Type'] },
                    reason: 'group_deleted',
                    statuses: { kind: 'copied' },
                    to: null,
                }),
            ),
        ).toEqual({
            from: a,
            labels: { copied: ['Size'], matched: ['Type'] },
            reason: 'group_deleted',
            statuses: {
                boardsReset: 0,
                kind: 'copied',
                removed: [],
                tasksReset: 0,
            },
            to: null,
        });
        expect(
            parseGroupMove(
                JSON.stringify({
                    from: null,
                    labels: { copied: [], matched: [] },
                    statuses: {
                        boards_reset: 1,
                        kind: 'replaced',
                        removed: ['Doing', 'Review'],
                        tasks_reset: 12,
                    },
                    to: b,
                }),
            )?.statuses,
        ).toEqual({
            boardsReset: 1,
            kind: 'replaced',
            removed: ['Doing', 'Review'],
            tasksReset: 12,
        });
        expect(parseGroupMove(JSON.stringify({ from: null, to: null }))).toBe(
            null,
        );
        expect(parseGroupMove('not json')).toBeNull();
        expect(parseGroupMove(null)).toBeNull();
        expect(parseGroupMove('"text"')).toBeNull();
    });

    it.concurrent(
        "reads a statuses switch's activity details",
        ({ expect }) => {
            const group = { id: 'g1', name: 'Clients' };
            expect(
                parseStatusesSwitch(
                    JSON.stringify({
                        group,
                        statuses: { kind: 'copied' },
                        switch: 'own',
                    }),
                ),
            ).toEqual({
                group,
                statuses: {
                    boardsReset: 0,
                    kind: 'copied',
                    removed: [],
                    tasksReset: 0,
                },
                switch: 'own',
            });
            expect(
                parseStatusesSwitch(
                    JSON.stringify({
                        group,
                        statuses: null,
                        switch: 'inherit',
                    }),
                ),
            ).toEqual({ group, statuses: null, switch: 'inherit' });
            // A move's details are not a switch's.
            expect(
                parseStatusesSwitch(JSON.stringify({ from: group, to: null })),
            ).toBeNull();
            expect(parseStatusesSwitch('not json')).toBeNull();
            expect(parseStatusesSwitch(undefined)).toBeNull();
        },
    );

    it.concurrent('reads a project move event', ({ expect }) => {
        const frame = (data: unknown, workspace = 'w1') => ({
            data,
            type: 'project.event',
            workspace,
        });
        expect(
            parseProjectMoved(
                frame({
                    data: { from: null, to: 'g2' },
                    project: 'p1',
                    type: 'project.moved',
                }),
                'w1',
            ),
        ).toEqual({ from: null, project: 'p1', to: 'g2' });
        expect(
            parseProjectMoved(
                frame({ project: 'p1', type: 'project.updated' }),
                'w1',
            ),
        ).toBeNull();
        expect(
            parseProjectMoved(
                frame({ project: 'p1', type: 'project.moved' }, 'w2'),
                'w1',
            ),
        ).toBeNull();
    });

    it.concurrent("reads a move's label conflicts", ({ expect }) => {
        const conflicts = [
            { code: 'category_name_used', names: ['client'] },
            { code: 'value_missing', names: ['client::acme', 42] },
            { names: ['bad'] },
        ];
        expect(
            moveConflicts({
                isAxiosError: true,
                response: {
                    data: {
                        data: { conflicts },
                        message: 'no',
                        type: 'ProjectMoveConflicts',
                    },
                    status: 409,
                },
            }),
        ).toEqual([
            { code: 'category_name_used', names: ['client'] },
            { code: 'value_missing', names: ['client::acme'] },
        ]);
        expect(moveConflicts(refusal('ProjectArchived'))).toBeNull();
    });
});
