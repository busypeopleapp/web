import {
    canMoveUnder,
    closedLastSubTask,
    isSubTaskDone,
    openSubTaskCount,
    splitSubTasks,
    subTaskCounts,
    subTaskProgress,
} from '@busypeople/lib/projects/sub-tasks';

import { describe, expect, it } from 'vitest';

const open = (id: string) => ({ completed_at: null, id });
const completed = (id: string) => ({ completed_at: '2026-12-01', id });
const archived = (id: string) => ({ archived_at: '2026-12-01', id });

describe('isSubTaskDone', () => {
    it('is done once completed or archived', () => {
        expect(isSubTaskDone(open('a'))).toBe(false);
        expect(isSubTaskDone(completed('a'))).toBe(true);
        expect(isSubTaskDone(archived('a'))).toBe(true);
    });
});

describe('splitSubTasks', () => {
    it('puts the open ones first, each group in its order', () => {
        const { done, open: left } = splitSubTasks([
            completed('a'),
            open('b'),
            archived('c'),
            open('d'),
        ]);
        expect(left.map((t) => t.id)).toEqual(['b', 'd']);
        expect(done.map((t) => t.id)).toEqual(['a', 'c']);
    });

    it('handles no subtasks', () => {
        expect(splitSubTasks([])).toEqual({ done: [], open: [] });
    });
});

describe('subTaskProgress', () => {
    it('counts the completed ones, leaving archived ones out', () => {
        expect(
            subTaskProgress([
                completed('a'),
                open('b'),
                archived('c'),
                open('d'),
            ]),
        ).toEqual({ done: 1, total: 3 });
    });

    it('is 0/0 with no subtasks', () => {
        expect(subTaskProgress([])).toEqual({ done: 0, total: 0 });
    });
});

describe('closedLastSubTask', () => {
    const parent = (done: number, total: number) => ({
        sub_tasks_count: total,
        sub_tasks_done_count: done,
    });

    it('is the last one once every subtask of the parent is done', () => {
        expect(
            closedLastSubTask({
                completed_at: '2026-12-03',
                parent: parent(3, 3),
            }),
        ).toBe(true);
    });

    it('is not while others are open', () => {
        expect(
            closedLastSubTask({
                completed_at: '2026-12-03',
                parent: parent(2, 3),
            }),
        ).toBe(false);
    });

    it('is not for a reopened subtask or a top-level task', () => {
        expect(
            closedLastSubTask({ completed_at: null, parent: parent(3, 3) }),
        ).toBe(false);
        expect(closedLastSubTask({ completed_at: '2026-12-03' })).toBe(false);
        expect(
            closedLastSubTask({ completed_at: '2026-12-03', parent: null }),
        ).toBe(false);
    });

    it('is not with no subtask counted (all archived)', () => {
        expect(
            closedLastSubTask({
                completed_at: '2026-12-03',
                parent: parent(0, 0),
            }),
        ).toBe(false);
    });
});

describe('subTaskCounts', () => {
    it('reads missing counts as 0', () => {
        expect(subTaskCounts({})).toEqual({ done: 0, total: 0 });
        expect(subTaskCounts({ sub_tasks_count: 5 })).toEqual({
            done: 0,
            total: 5,
        });
        expect(
            subTaskCounts({ sub_tasks_count: 5, sub_tasks_done_count: 2 }),
        ).toEqual({ done: 2, total: 5 });
    });
});

describe('openSubTaskCount', () => {
    it('is what is left of the total, never below 0', () => {
        expect(openSubTaskCount({})).toBe(0);
        expect(
            openSubTaskCount({ sub_tasks_count: 5, sub_tasks_done_count: 2 }),
        ).toBe(3);
        expect(
            openSubTaskCount({ sub_tasks_count: 2, sub_tasks_done_count: 3 }),
        ).toBe(0);
    });
});

describe('canMoveUnder', () => {
    const task = { id: 't1' };
    const parent = { id: 'p1' };

    it('moves a task without subtasks under a top-level task', () => {
        expect(canMoveUnder(task, parent)).toBe(true);
        expect(canMoveUnder({ id: 't1', parent_task: 'p2' }, parent)).toBe(
            true,
        );
    });

    it('refuses one level more, itself, an archived parent', () => {
        expect(canMoveUnder(task, { id: 'p1', parent_task: 'p0' })).toBe(false);
        expect(canMoveUnder({ id: 't1', sub_tasks_count: 2 }, parent)).toBe(
            false,
        );
        expect(canMoveUnder(task, { id: 't1' })).toBe(false);
        expect(
            canMoveUnder(task, { archived_at: '2026-12-01', id: 'p1' }),
        ).toBe(false);
    });

    it('refuses the parent it already has', () => {
        expect(canMoveUnder({ id: 't1', parent_task: 'p1' }, parent)).toBe(
            false,
        );
    });
});
