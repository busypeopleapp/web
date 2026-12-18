import {
    boardFormSchema,
    boardPatchInput,
    boardPostInput,
    formValuesOf,
} from '@busypeople/app/pages/workspace/projects/boards/form-schema';
import type { Board } from '@busypeople/app/pages/workspace/projects/boards/permissions';

import { describe, expect, it } from 'vitest';

const STATUS = '0190a6f0-7b1c-7cc3-9d2e-1f2a3b4c5d6e';
const USER = '0190a6f0-7b1c-7cc3-9d2e-2f2a3b4c5d6e';
const MILESTONE = '0190a6f0-7b1c-7cc3-9d2e-3f2a3b4c5d6e';

const board: Board = {
    assignees: [USER],
    created_at: '2026-01-01T00:00:00Z',
    current_sprint: true,
    id: 'b1',
    include_archived: false,
    include_completed: true,
    include_todo: true,
    labels: '',
    milestones: [MILESTONE],
    name: 'Sprint',
    owner: USER,
    project: 'p',
    shared: false,
    slug: 'sprint',
    sprints: [3],
    statuses: [STATUS],
    updated_at: '2026-01-01T00:00:00Z',
};

const errorPaths = (values: unknown) => {
    const result = boardFormSchema.safeParse(values);
    return result.success
        ? []
        : result.error.issues.map((issue) => issue.path.join('.'));
};

describe.concurrent(
    '@busypeople/app/pages/workspace/projects/boards/form-schema',
    () => {
        it.concurrent(
            'accepts the values of an existing board',
            ({ expect }) => {
                const result = boardFormSchema.safeParse(formValuesOf(board));
                expect(result.success).toBe(true);
                expect(result.data?.sprints).toEqual(['current', '3']);
            },
        );

        it.concurrent('requires a name for a new board', ({ expect }) => {
            expect(errorPaths(formValuesOf())).toEqual(['name']);
            expect(errorPaths({ ...formValuesOf(), name: '   ' })).toEqual([
                'name',
            ]);
        });

        it.concurrent(
            'trims the name before checking its length',
            ({ expect }) => {
                const name = ` ${'a'.repeat(128)} `;
                const result = boardFormSchema.safeParse({
                    ...formValuesOf(),
                    name,
                });
                expect(result.data?.name).toBe('a'.repeat(128));
                expect(
                    errorPaths({ ...formValuesOf(), name: 'a'.repeat(129) }),
                ).toEqual(['name']);
            },
        );

        it.concurrent('only takes ids as filters', ({ expect }) => {
            expect(
                errorPaths({
                    ...formValuesOf(board),
                    assignees: ['nope'],
                    milestones: ['nope'],
                    statuses: ['nope'],
                }),
            ).toEqual(['assignees.0', 'milestones.0', 'statuses.0']);
        });

        it.concurrent(
            'takes a label filter of 1000 characters at most',
            ({ expect }) => {
                expect(
                    errorPaths({ ...formValuesOf(board), labels: 'a::b' }),
                ).toEqual([]);
                expect(
                    errorPaths({
                        ...formValuesOf(board),
                        labels: 'a'.repeat(1001),
                    }),
                ).toEqual(['labels']);
            },
        );
    },
);

const sprintBoard: Board = {
    assignees: ['u1'],
    created_at: '2026-01-01T00:00:00Z',
    current_sprint: false,
    id: 'b1',
    include_archived: false,
    include_completed: true,
    include_todo: true,
    labels: '',
    milestones: ['m1'],
    name: 'Sprint',
    owner: 'u1',
    project: 'p',
    shared: false,
    slug: 'sprint',
    sprints: [3],
    statuses: ['s1', 's2'],
    updated_at: '2026-01-01T00:00:00Z',
};

describe('boardPostInput', () => {
    it('trims the name and only sends shared when true', () => {
        const values = { ...formValuesOf(), name: ' New ' };
        expect(boardPostInput(values)).toEqual({
            assignees: [],
            include_archived: false,
            include_completed: false,
            include_todo: true,
            milestones: [],
            name: 'New',
            statuses: [],
        });
        expect(boardPostInput({ ...values, shared: true }).shared).toBe(true);
    });

    it('sends the label filter only when set', () => {
        const values = { ...formValuesOf(), name: 'New' };
        expect(boardPostInput(values)).not.toHaveProperty('labels');
        expect(
            boardPostInput({ ...values, labels: 'tag::[ci, web]' }).labels,
        ).toBe('tag::[ci, web]');
    });

    it('sends the sprint filter only when set', () => {
        const values = {
            ...formValuesOf(),
            name: 'New',
            sprints: ['5', 'current', '4'],
        };
        expect(boardPostInput(values)).toMatchObject({
            current_sprint: true,
            sprints: [4, 5],
        });
    });
});

describe('boardPatchInput', () => {
    it('returns null when nothing changed', () => {
        expect(
            boardPatchInput(sprintBoard, formValuesOf(sprintBoard)),
        ).toBeNull();
    });

    it('only sends changed fields', () => {
        expect(
            boardPatchInput(sprintBoard, {
                ...formValuesOf(sprintBoard),
                shared: true,
            }),
        ).toEqual({ shared: true });
        expect(
            boardPatchInput(sprintBoard, {
                ...formValuesOf(sprintBoard),
                includeTodo: false,
            }),
        ).toEqual({ include_todo: false });
        expect(
            boardPatchInput(sprintBoard, {
                ...formValuesOf(sprintBoard),
                milestones: [],
            }),
        ).toEqual({ milestones: [] });
        expect(
            boardPatchInput(sprintBoard, {
                ...formValuesOf(sprintBoard),
                name: 'Sprint 2',
                statuses: ['s2', 's1'],
            }),
        ).toEqual({ name: 'Sprint 2', statuses: ['s2', 's1'] });
    });

    it('reads and sends the sprint filter', () => {
        expect(formValuesOf(sprintBoard).sprints).toEqual(['3']);
        expect(
            boardPatchInput(sprintBoard, {
                ...formValuesOf(sprintBoard),
                sprints: ['3', 'current'],
            }),
        ).toEqual({ current_sprint: true });
        expect(
            boardPatchInput(sprintBoard, {
                ...formValuesOf(sprintBoard),
                sprints: [],
            }),
        ).toEqual({ sprints: [] });
    });

    it('sends the label filter when it changed', () => {
        const filtered = { ...sprintBoard, labels: 'tag::[ci]' };
        expect(
            boardPatchInput(filtered, { ...formValuesOf(filtered) }),
        ).toBeNull();
        expect(
            boardPatchInput(filtered, {
                ...formValuesOf(filtered),
                labels: 'tag::[ci, web]',
            }),
        ).toEqual({ labels: 'tag::[ci, web]' });
        // Cleared: an empty expression.
        expect(
            boardPatchInput(filtered, {
                ...formValuesOf(filtered),
                labels: '',
            }),
        ).toEqual({ labels: '' });
        expect(formValuesOf(filtered).labels).toBe('tag::[ci]');
    });

    it('sends empty lists to clear them', () => {
        expect(
            boardPatchInput(sprintBoard, {
                ...formValuesOf(sprintBoard),
                assignees: [],
                statuses: [],
            }),
        ).toEqual({ assignees: [], statuses: [] });
    });
});
