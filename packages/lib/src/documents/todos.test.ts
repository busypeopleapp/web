import { findTodo } from '@busypeople/lib/documents/todos';

import { describe, expect, it } from 'vitest';

const date = (day: string) => ({ attrs: { date: day }, type: 'dateMention' });
const todo = (attrs: object, ...content: object[]) => ({
    attrs,
    content: [{ content, type: 'paragraph' }],
    type: 'taskItem',
});
const DOC = {
    content: [
        {
            attrs: { 'busypeople.id': 'b1' },
            content: [
                todo({ checked: false }, date('2026-12-01')),
                todo({ checked: true, task: 't1' }, date('2026-12-02')),
            ],
            type: 'taskList',
        },
        {
            attrs: { 'busypeople.id': 'b2' },
            content: [todo({ task: 't2' }, date('2026-12-03'))],
            type: 'taskList',
        },
    ],
    type: 'doc',
};

describe('findTodo', () => {
    it('finds the to-do of a block by its first date', () => {
        expect(findTodo(DOC, 'b1', '2026-12-02')).toEqual({
            checked: true,
            task: 't1',
        });
        expect(findTodo(DOC, 'b1', '2026-12-01')).toEqual({
            checked: false,
            task: null,
        });
    });

    it('looks in the whole page without a block', () => {
        expect(findTodo(DOC, null, '2026-12-03')?.task).toBe('t2');
    });

    it('finds nothing elsewhere', () => {
        expect(findTodo(DOC, 'b2', '2026-12-01')).toBeNull();
        expect(findTodo(null, null, '2026-12-01')).toBeNull();
    });
});
