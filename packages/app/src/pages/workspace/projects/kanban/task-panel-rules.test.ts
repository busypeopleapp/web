import {
    CLOSED_COLUMN,
    COMPLETED_COLUMN,
    type Status,
    TODO_COLUMN,
} from '@busypeople/app/pages/workspace/projects/kanban/rules';
import {
    completesTask,
    pickedColumnOf,
    statusChange,
    statusChoices,
} from '@busypeople/app/pages/workspace/projects/kanban/task-panel-rules';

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

const statuses = [status('doing', true), status('done', false, ['doing'])];
const done = '2026-02-01T00:00:00Z';

describe('pickedColumnOf', () => {
    it('puts completed tasks in Completed', () => {
        expect(
            pickedColumnOf({ completed_at: done, status: 'doing' }, statuses),
        ).toBe(COMPLETED_COLUMN);
        expect(pickedColumnOf({ status: 'doing' }, statuses)).toBe('doing');
        expect(pickedColumnOf({}, statuses)).toBe(TODO_COLUMN);
    });

    it('puts closed tasks in Closed', () => {
        expect(
            pickedColumnOf(
                {
                    closed: true,
                    completed_at: done,
                    status: 'doing',
                },
                statuses,
            ),
        ).toBe(CLOSED_COLUMN);
    });
});

describe('statusChoices', () => {
    it('follows the status graph', () => {
        expect(statusChoices({}, statuses)).toEqual([
            TODO_COLUMN,
            'doing',
            COMPLETED_COLUMN,
            CLOSED_COLUMN,
        ]);
        expect(statusChoices({ status: 'doing' }, statuses)).toEqual([
            TODO_COLUMN,
            'doing',
            'done',
            COMPLETED_COLUMN,
            CLOSED_COLUMN,
        ]);
    });

    it('checks a completed task from its status', () => {
        expect(
            statusChoices({ completed_at: done, status: 'done' }, statuses),
        ).toEqual([TODO_COLUMN, 'done', COMPLETED_COLUMN, CLOSED_COLUMN]);
    });

    it('checks a closed task from its status', () => {
        expect(
            statusChoices(
                { closed: true, completed_at: done, status: 'done' },
                statuses,
            ),
        ).toEqual([TODO_COLUMN, 'done', COMPLETED_COLUMN, CLOSED_COLUMN]);
    });
});

describe('statusChange', () => {
    it('does nothing for the current column', () => {
        expect(statusChange({ status: 'doing' }, 'doing', statuses)).toEqual(
            {},
        );
    });

    it('completes a task', () => {
        expect(
            statusChange({ status: 'doing' }, COMPLETED_COLUMN, statuses),
        ).toEqual({
            completed: true,
        });
    });

    it('closes a task, completed or not', () => {
        expect(
            statusChange({ status: 'doing' }, CLOSED_COLUMN, statuses),
        ).toEqual({
            closed: true,
        });
        expect(
            statusChange(
                { completed_at: done, status: 'doing' },
                CLOSED_COLUMN,
                statuses,
            ),
        ).toEqual({ closed: true });
    });

    it('completes a closed task', () => {
        expect(
            statusChange(
                { closed: true, completed_at: done, status: 'doing' },
                COMPLETED_COLUMN,
                statuses,
            ),
        ).toEqual({ completed: true });
    });

    it('reopens a closed task', () => {
        const task = { closed: true, completed_at: done, status: 'doing' };
        expect(statusChange(task, 'doing', statuses)).toEqual({
            closed: false,
        });
        expect(statusChange(task, 'done', statuses)).toEqual({
            closed: false,
            status: 'done',
        });
    });

    it('changes the status, null for Todo', () => {
        expect(statusChange({ status: 'doing' }, 'done', statuses)).toEqual({
            status: 'done',
        });
        expect(
            statusChange({ status: 'doing' }, TODO_COLUMN, statuses),
        ).toEqual({
            status: null,
        });
    });

    it('reopens a completed task', () => {
        const task = { completed_at: done, status: 'doing' };
        expect(statusChange(task, 'doing', statuses)).toEqual({
            completed: false,
        });
        expect(statusChange(task, 'done', statuses)).toEqual({
            completed: false,
            status: 'done',
        });
    });
});

describe('statuses that complete', () => {
    const all = [
        status('doing', true),
        status('done', true, ['doing'], true),
        status('shipped', false, ['done'], true),
    ];
    const completed = (id: string) => ({ completed_at: done, status: id });

    it('show the tasks they completed', () => {
        expect(pickedColumnOf(completed('done'), all)).toBe('done');
        expect(pickedColumnOf(completed('doing'), all)).toBe(COMPLETED_COLUMN);
    });

    it('do not offer Completed to a task they completed', () => {
        expect(statusChoices(completed('done'), all)).toEqual([
            TODO_COLUMN,
            'done',
            'shipped',
            CLOSED_COLUMN,
        ]);
        // Left open when the status was set to complete its tasks.
        expect(statusChoices({ status: 'done' }, all)).toContain(
            COMPLETED_COLUMN,
        );
    });

    it('complete with the status alone', () => {
        const change = statusChange({ status: 'doing' }, 'done', all);
        expect(change).toEqual({ status: 'done' });
        expect(completesTask({ status: 'doing' }, change, all)).toBe(true);
    });

    it('reopen by leaving, the server does it', () => {
        expect(statusChange(completed('done'), TODO_COLUMN, all)).toEqual({
            status: null,
        });
    });

    it('keep a completed task completed', () => {
        const change = statusChange(completed('doing'), 'done', all);
        expect(change).toEqual({ status: 'done' });
        expect(completesTask(completed('doing'), change, all)).toBe(false);
    });

    it('complete a closed task, whose status alone would not', () => {
        const closed = { closed: true, ...completed('doing') };
        const change = statusChange(closed, 'done', all);
        expect(change).toEqual({ completed: true, status: 'done' });
        expect(completesTask(closed, change, all)).toBe(true);
        expect(
            statusChange({ closed: true, ...completed('done') }, 'done', all),
        ).toEqual({ completed: true });
    });
});

describe('completesTask', () => {
    it('tells a completion from the other changes', () => {
        expect(
            completesTask({ status: 'doing' }, { completed: true }, statuses),
        ).toBe(true);
        expect(
            completesTask({ status: 'doing' }, { status: 'done' }, statuses),
        ).toBe(false);
        expect(completesTask({}, { closed: true }, statuses)).toBe(false);
    });
});
