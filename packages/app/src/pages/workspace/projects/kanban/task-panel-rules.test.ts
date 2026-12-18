import {
    CLOSED_COLUMN,
    COMPLETED_COLUMN,
    type Status,
    TODO_COLUMN,
} from '@busypeople/app/pages/workspace/projects/kanban/rules';
import {
    boardColumnOf,
    statusChange,
    statusChoices,
} from '@busypeople/app/pages/workspace/projects/kanban/task-panel-rules';

import { describe, expect, it } from 'vitest';

const status = (
    id: string,
    fromTodo: boolean,
    afterStatuses: string[] = [],
): Status => ({
    after_statuses: afterStatuses,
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

describe('boardColumnOf', () => {
    it('puts completed tasks in Completed', () => {
        expect(boardColumnOf({ completed_at: done, status: 'doing' })).toBe(
            COMPLETED_COLUMN,
        );
        expect(boardColumnOf({ status: 'doing' })).toBe('doing');
        expect(boardColumnOf({})).toBe(TODO_COLUMN);
    });

    it('puts closed tasks in Closed', () => {
        expect(
            boardColumnOf({
                closed: true,
                completed_at: done,
                status: 'doing',
            }),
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
        expect(statusChange({ status: 'doing' }, 'doing')).toEqual({});
    });

    it('completes a task', () => {
        expect(statusChange({ status: 'doing' }, COMPLETED_COLUMN)).toEqual({
            completed: true,
        });
    });

    it('closes a task, completed or not', () => {
        expect(statusChange({ status: 'doing' }, CLOSED_COLUMN)).toEqual({
            closed: true,
        });
        expect(
            statusChange(
                { completed_at: done, status: 'doing' },
                CLOSED_COLUMN,
            ),
        ).toEqual({ closed: true });
    });

    it('completes a closed task', () => {
        expect(
            statusChange(
                { closed: true, completed_at: done, status: 'doing' },
                COMPLETED_COLUMN,
            ),
        ).toEqual({ completed: true });
    });

    it('reopens a closed task', () => {
        const task = { closed: true, completed_at: done, status: 'doing' };
        expect(statusChange(task, 'doing')).toEqual({ closed: false });
        expect(statusChange(task, 'done')).toEqual({
            closed: false,
            status: 'done',
        });
    });

    it('changes the status, null for Todo', () => {
        expect(statusChange({ status: 'doing' }, 'done')).toEqual({
            status: 'done',
        });
        expect(statusChange({ status: 'doing' }, TODO_COLUMN)).toEqual({
            status: null,
        });
    });

    it('reopens a completed task', () => {
        const task = { completed_at: done, status: 'doing' };
        expect(statusChange(task, 'doing')).toEqual({ completed: false });
        expect(statusChange(task, 'done')).toEqual({
            completed: false,
            status: 'done',
        });
    });
});
