import {
    boardColumnOf,
    boardStatuses,
    buildPositionRequest,
    canMove,
    CLOSED_COLUMN,
    COMPLETED_COLUMN,
    type ColumnTasks,
    columnOf,
    completingIds,
    dropStateOf,
    filtersKey,
    moveTask,
    NO_FILTERS,
    orderStatuses,
    type Status,
    statusOfColumn,
    type Task,
    TODO_COLUMN,
} from '@busypeople/app/pages/workspace/projects/kanban/rules';

import { describe, expect, it } from 'vitest';

const status = (
    id: string,
    fromTodo: boolean,
    afterStatuses: string[] = [],
    completes = false,
): Status => ({
    after_statuses: afterStatuses,
    completes,
    created_at: '2026-01-01T00:00:00Z',
    from_todo: fromTodo,
    id,
    name: id,
    project: 'p',
    scope: 'project',
    updated_at: '2026-01-01T00:00:00Z',
});

const task = (id: string, position = 0): Task => ({
    comments_count: 0,
    created_at: '2026-01-01T00:00:00Z',
    created_via_app: null,
    id,
    labels: [],
    name: id,
    number: 1,
    position,
    project: 'p',
    updated_at: '2026-01-01T00:00:00Z',
    updated_via_app: null,
});

const ids = (tasks: Task[]) => tasks.map((t) => t.id);

// Todo -> doing -> review -> done, and review -> doing (a loop).
const doing = status('doing', true, ['review']);
const review = status('review', false, ['doing']);
const done = status('done', false, ['review']);
const orphan = status('orphan', false);
const statusById = new Map([doing, review, done, orphan].map((s) => [s.id, s]));

// A board: Todo has a, b, c; doing has d, e; review is empty.
const board = (): ColumnTasks => ({
    doing: [task('d', 0), task('e', 1)],
    review: [],
    [TODO_COLUMN]: [task('a', 0), task('b', 1), task('c', 2)],
});

describe('statusOfColumn', () => {
    it('saves null for the Todo column', () => {
        expect(statusOfColumn(TODO_COLUMN)).toBeNull();
    });

    it('saves the status id for a status column', () => {
        expect(statusOfColumn('review')).toBe('review');
    });
});

describe('canMove', () => {
    it('always allows moving back to Todo', () => {
        expect(canMove('doing', TODO_COLUMN, statusById)).toBe(true);
        expect(canMove('done', TODO_COLUMN, statusById)).toBe(true);
        expect(canMove('orphan', TODO_COLUMN, statusById)).toBe(true);
    });

    it('does not count a reorder in the own column as a move', () => {
        expect(canMove(TODO_COLUMN, TODO_COLUMN, statusById)).toBe(false);
        expect(canMove('doing', 'doing', statusById)).toBe(false);
    });

    it('follows from_todo for tasks in Todo', () => {
        expect(canMove(TODO_COLUMN, 'doing', statusById)).toBe(true);
        expect(canMove(TODO_COLUMN, 'review', statusById)).toBe(false);
    });

    it('follows after_statuses for other tasks', () => {
        expect(canMove('doing', 'review', statusById)).toBe(true);
        expect(canMove('review', 'doing', statusById)).toBe(true);
        expect(canMove('doing', 'done', statusById)).toBe(false);
    });

    it('refuses unknown statuses', () => {
        expect(canMove('doing', 'missing', statusById)).toBe(false);
    });
});

describe('dropStateOf', () => {
    const dragging = { from: 'doing', task: task('t') };

    it('is idle when nothing is dragged', () => {
        expect(dropStateOf('review', null, statusById)).toBe('idle');
    });

    it('marks the source, allowed and forbidden columns', () => {
        expect(dropStateOf('doing', dragging, statusById)).toBe('source');
        expect(dropStateOf('review', dragging, statusById)).toBe('allowed');
        expect(dropStateOf(TODO_COLUMN, dragging, statusById)).toBe('allowed');
        expect(dropStateOf('done', dragging, statusById)).toBe('forbidden');
    });
});

describe('orderStatuses', () => {
    it('orders along the workflow, unreachable statuses last', () => {
        const ordered = orderStatuses([orphan, done, review, doing]);
        expect(ordered.map((s) => s.id)).toStrictEqual([
            'doing',
            'review',
            'done',
            'orphan',
        ]);
    });
});

describe('columnOf', () => {
    it('finds the column showing a task', () => {
        expect(columnOf(board(), 'e')).toBe('doing');
        expect(columnOf(board(), 'missing')).toBeUndefined();
    });
});

describe('moveTask', () => {
    it('reorders inside a column', () => {
        const moved = moveTask(board(), 'c', TODO_COLUMN, TODO_COLUMN, 0);
        expect(ids(moved[TODO_COLUMN])).toStrictEqual(['c', 'a', 'b']);
    });

    it('moves to another column at the given place', () => {
        const moved = moveTask(board(), 'b', TODO_COLUMN, 'doing', 1);
        expect(ids(moved[TODO_COLUMN])).toStrictEqual(['a', 'c']);
        expect(ids(moved.doing)).toStrictEqual(['d', 'b', 'e']);
    });

    it('moves into an empty column', () => {
        const moved = moveTask(board(), 'd', 'doing', 'review', 0);
        expect(ids(moved.review)).toStrictEqual(['d']);
    });

    it('clamps the place to the end of the column', () => {
        const moved = moveTask(board(), 'a', TODO_COLUMN, 'doing', 99);
        expect(ids(moved.doing)).toStrictEqual(['d', 'e', 'a']);
    });

    it('does not modify its input', () => {
        const before = board();
        moveTask(before, 'a', TODO_COLUMN, 'doing', 0);
        expect(ids(before[TODO_COLUMN])).toStrictEqual(['a', 'b', 'c']);
        expect(ids(before.doing)).toStrictEqual(['d', 'e']);
    });
});

// The request a drop sends, for the column after the drop.
const requestFor = (from: string, to: string, taskId: string, index: number) =>
    buildPositionRequest(
        from,
        to,
        moveTask(board(), taskId, from, to, index)[to],
        taskId,
    );

describe('buildPositionRequest', () => {
    describe('same column', () => {
        it('omits status and anchors on the task above', () => {
            // a, b, c -> b, a, c: "a" goes after "b".
            const body = requestFor(TODO_COLUMN, TODO_COLUMN, 'a', 1);
            expect(body).toStrictEqual({ after: 'b' });
            expect(body).not.toHaveProperty('status');
        });

        it('anchors on the task above, not on the moved task', () => {
            // a, b, c -> a, c, b: "b" goes after "c".
            expect(requestFor(TODO_COLUMN, TODO_COLUMN, 'b', 2)).toStrictEqual({
                after: 'c',
            });
        });

        it('sends after: null when dropped at the top', () => {
            expect(requestFor(TODO_COLUMN, TODO_COLUMN, 'c', 0)).toStrictEqual({
                after: null,
            });
        });
    });

    describe('other column', () => {
        it('sends the target status and the task above', () => {
            // Todo "b" between "d" and "e" of doing.
            expect(requestFor(TODO_COLUMN, 'doing', 'b', 1)).toStrictEqual({
                after: 'd',
                status: 'doing',
            });
        });

        it('sends after: null when dropped at the top', () => {
            expect(requestFor(TODO_COLUMN, 'doing', 'b', 0)).toStrictEqual({
                after: null,
                status: 'doing',
            });
        });

        it('sends after: null when dropped in an empty column', () => {
            expect(requestFor('doing', 'review', 'e', 0)).toStrictEqual({
                after: null,
                status: 'review',
            });
        });

        it('anchors on the last task when dropped at the bottom', () => {
            expect(requestFor(TODO_COLUMN, 'doing', 'a', 2)).toStrictEqual({
                after: 'e',
                status: 'doing',
            });
        });
    });

    describe('todo column', () => {
        it('sends status: null when dropped in Todo', () => {
            expect(requestFor('doing', TODO_COLUMN, 'd', 1)).toStrictEqual({
                after: 'a',
                status: null,
            });
        });

        it('sends status: null and after: null at the top of Todo', () => {
            expect(requestFor('doing', TODO_COLUMN, 'e', 0)).toStrictEqual({
                after: null,
                status: null,
            });
        });
    });
});

describe('boardStatuses', () => {
    const statuses = [
        status('done', false, ['doing']),
        status('doing', true),
        status('review', false, ['doing']),
    ];

    it('keeps the board order', () => {
        expect(
            boardStatuses(statuses, ['review', 'done']).map((s) => s.id),
        ).toEqual(['review', 'done']);
    });

    it('skips unknown statuses', () => {
        expect(
            boardStatuses(statuses, ['gone', 'done']).map((s) => s.id),
        ).toEqual(['done']);
    });

    it('shows every status in workflow order when empty', () => {
        expect(boardStatuses(statuses, []).map((s) => s.id)).toEqual([
            'doing',
            'done',
            'review',
        ]);
    });

    it('shows every status when no board status is left', () => {
        expect(boardStatuses(statuses, ['gone'])).toHaveLength(3);
    });
});

describe('filtersKey', () => {
    it('changes with the filters', () => {
        expect(filtersKey(NO_FILTERS)).not.toEqual(
            filtersKey({ ...NO_FILTERS, archived: true }),
        );
        expect(filtersKey(NO_FILTERS)).not.toEqual(
            filtersKey({ ...NO_FILTERS, milestones: ['m1'] }),
        );
        expect(filtersKey(NO_FILTERS)).not.toEqual(
            filtersKey({ ...NO_FILTERS, labels: 'tag::ci' }),
        );
        expect(filtersKey(NO_FILTERS)).toEqual(
            filtersKey({
                archived: false,
                assignees: [],
                labels: '',
                milestones: [],
                sprints: [],
            }),
        );
    });
});

describe('Completed column', () => {
    const doing = status('doing', true);
    const done = status('done', false, ['doing']);
    const byId = new Map([doing, done].map((s) => [s.id, s]));

    it('accepts a task from any column', () => {
        expect(canMove(TODO_COLUMN, COMPLETED_COLUMN, byId)).toBe(true);
        expect(canMove('doing', COMPLETED_COLUMN, byId)).toBe(true);
        expect(canMove(COMPLETED_COLUMN, COMPLETED_COLUMN, byId)).toBe(false);
    });

    it('checks a reopened task from its own status', () => {
        // Completed in "doing": may go to "done" and back to "doing".
        expect(canMove(COMPLETED_COLUMN, 'done', byId, 'doing')).toBe(true);
        expect(canMove(COMPLETED_COLUMN, 'doing', byId, 'doing')).toBe(true);
        // Completed in "done": "doing" only accepts tasks from Todo.
        expect(canMove(COMPLETED_COLUMN, 'doing', byId, 'done')).toBe(false);
        expect(canMove(COMPLETED_COLUMN, TODO_COLUMN, byId, 'done')).toBe(true);
    });

    it('reopens a task dragged out of it', () => {
        const target = [{ id: 'a' }, { id: 't' }] as Task[];
        expect(
            buildPositionRequest(COMPLETED_COLUMN, 'doing', target, 't'),
        ).toEqual({ after: 'a', reopen: true, status: 'doing' });
        expect(
            buildPositionRequest(COMPLETED_COLUMN, TODO_COLUMN, target, 'a'),
        ).toEqual({ after: null, reopen: true, status: null });
    });
});

describe('statuses that complete', () => {
    const doing = status('doing', true);
    const done = status('done', false, ['doing'], true);
    const byId = new Map([doing, done].map((s) => [s.id, s]));
    const completing = completingIds([doing, done]);
    const at = '2026-02-01T00:00:00Z';
    const completed = (statusId: string): Task => ({
        ...task('t'),
        completed_at: at,
        status: statusId,
    });

    it('keep their completed tasks in their column', () => {
        expect([...completing]).toEqual(['done']);
        expect(boardColumnOf(completed('done'), completing)).toBe('done');
        expect(boardColumnOf(completed('doing'), completing)).toBe(
            COMPLETED_COLUMN,
        );
        expect(
            boardColumnOf({ ...completed('done'), closed: true }, completing),
        ).toBe(CLOSED_COLUMN);
    });

    it('leave them in Completed when not on the board', () => {
        expect(boardColumnOf(completed('done'), new Set())).toBe(
            COMPLETED_COLUMN,
        );
    });

    it('refuse Completed to a task they completed, not to an open one', () => {
        const drag = { from: 'done', task: completed('done') };
        expect(dropStateOf(COMPLETED_COLUMN, drag, byId)).toBe('forbidden');
        expect(dropStateOf(TODO_COLUMN, drag, byId)).toBe('allowed');
        expect(
            dropStateOf(
                COMPLETED_COLUMN,
                { from: 'done', task: { ...task('t'), status: 'done' } },
                byId,
            ),
        ).toBe('allowed');
    });

    it('do not reopen a task dragged from Completed', () => {
        const target = [{ id: 't' }] as Task[];
        expect(
            buildPositionRequest(COMPLETED_COLUMN, 'done', target, 't', true),
        ).toEqual({ after: null, status: 'done' });
    });
});
