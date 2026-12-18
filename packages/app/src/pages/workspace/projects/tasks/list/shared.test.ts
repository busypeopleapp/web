import type {
    SubTaskState,
    Task,
} from '@busypeople/app/pages/workspace/projects/tasks/list/shared';
import {
    collectAllVisibleIds,
    foldKeyAction,
    parseDoneMode,
    rowDrop,
    serializeDoneMode,
} from '@busypeople/app/pages/workspace/projects/tasks/list/shared';

import { describe, expect, it } from 'vitest';

const key = (k: string, mods: Partial<Record<string, boolean>> = {}) => ({
    altKey: false,
    ctrlKey: false,
    key: k,
    metaKey: false,
    shiftKey: false,
    ...mods,
});
const parent = { fromField: false, hasSubTasks: true, isSubTask: false };
const sub = { fromField: false, hasSubTasks: false, isSubTask: true };

describe('foldKeyAction', () => {
    it('unfolds a folded parent with →, folds an unfolded one with ←', () => {
        expect(
            foldKeyAction(key('ArrowRight'), { ...parent, open: false }),
        ).toBe('unfold');
        expect(
            foldKeyAction(key('ArrowRight'), { ...parent, open: true }),
        ).toBeNull();
        expect(foldKeyAction(key('ArrowLeft'), { ...parent, open: true })).toBe(
            'fold',
        );
        expect(
            foldKeyAction(key('ArrowLeft'), { ...parent, open: false }),
        ).toBeNull();
    });

    it('goes from a subtask to its parent with ←', () => {
        expect(foldKeyAction(key('ArrowLeft'), { ...sub, open: false })).toBe(
            'to-parent',
        );
        expect(
            foldKeyAction(key('ArrowRight'), { ...sub, open: false }),
        ).toBeNull();
    });

    it('unfolds them all with Shift+→, from any row', () => {
        expect(
            foldKeyAction(key('ArrowRight', { shiftKey: true }), {
                ...sub,
                open: false,
            }),
        ).toBe('unfold-all');
    });

    it('leaves fields and modified keys alone', () => {
        expect(
            foldKeyAction(key('ArrowRight'), {
                ...parent,
                fromField: true,
                open: false,
            }),
        ).toBeNull();
        for (const mod of ['altKey', 'ctrlKey', 'metaKey']) {
            expect(
                foldKeyAction(key('ArrowRight', { [mod]: true }), {
                    ...parent,
                    open: false,
                }),
            ).toBeNull();
        }
        expect(
            foldKeyAction(key('ArrowDown'), { ...parent, open: false }),
        ).toBeNull();
    });
});

describe('collectAllVisibleIds', () => {
    it('lists the unfolded, loaded subtasks under their parent', () => {
        const tasks = [{ id: 'a' }, { id: 'b' }, { id: 'c' }] as Task[];
        const subStates = new Map<string, SubTaskState>([
            ['a', { kind: 'loaded', tasks: [{ id: 'a1' }] as Task[] }],
            ['b', { kind: 'loaded', tasks: [{ id: 'b1' }] as Task[] }],
            ['c', { kind: 'loading' }],
        ]);
        const open = new Set(['a', 'c']);
        expect(
            collectAllVisibleIds(tasks, (id) => open.has(id), subStates),
        ).toEqual(['a', 'a1', 'b', 'c']);
    });
});

describe('rowDrop', () => {
    const t = (id: string, more: Partial<Task> = {}) =>
        ({ id, ...more }) as Task;
    const top = t('a');
    const other = t('b');
    const subOfB = t('s1', { parent_task: 'b' });
    const subOfA = t('s2', { parent_task: 'a' });

    it('nests a task dropped on the middle of a top-level one', () => {
        expect(rowDrop(top, false, other, 'middle')).toEqual({
            parentTask: 'b',
        });
        expect(rowDrop(subOfA, false, other, 'middle')).toEqual({
            parentTask: 'b',
        });
    });

    it('places it after a subtask it is dropped on, in its group', () => {
        expect(rowDrop(top, false, subOfB, 'middle')).toEqual({
            after: 's1',
            parentTask: 'b',
        });
        expect(rowDrop(subOfA, false, subOfB, 'edge')).toEqual({
            after: 's1',
            parentTask: 'b',
        });
    });

    it('makes a subtask dropped on an edge a task of its own', () => {
        expect(rowDrop(subOfA, false, other, 'edge')).toEqual({
            parentTask: null,
        });
        expect(rowDrop(top, false, other, 'edge')).toBeNull();
    });

    it('refuses the group it is already in', () => {
        const sibling = t('s3', { parent_task: 'a' });
        expect(rowDrop(subOfA, false, sibling, 'middle')).toBeNull();
        expect(rowDrop(subOfA, false, sibling, 'edge')).toBeNull();
    });

    it('refuses itself, a parent with subtasks, its own parent, archived', () => {
        expect(rowDrop(top, false, top, 'middle')).toBeNull();
        expect(rowDrop(top, true, other, 'middle')).toBeNull();
        expect(rowDrop(other, true, subOfA, 'middle')).toBeNull();
        expect(rowDrop(subOfA, false, top, 'middle')).toBeNull();
        expect(rowDrop(top, false, subOfA, 'middle')).toBeNull();
        expect(
            rowDrop(
                top,
                false,
                t('c', { archived_at: '2026-12-01' }),
                'middle',
            ),
        ).toBeNull();
    });
});

describe('parseDoneMode / serializeDoneMode', () => {
    it('reads the three modes, and the earlier flag', () => {
        expect(parseDoneMode(null)).toBe('hide');
        expect(parseDoneMode('1')).toBe('show');
        expect(parseDoneMode('true')).toBe('show');
        expect(parseDoneMode('only')).toBe('only');
        expect(parseDoneMode('nope')).toBe('hide');
    });

    it('round-trips', () => {
        for (const mode of ['hide', 'show', 'only'] as const) {
            expect(parseDoneMode(serializeDoneMode(mode) ?? null)).toBe(mode);
        }
        expect(serializeDoneMode('hide')).toBeUndefined();
    });
});
