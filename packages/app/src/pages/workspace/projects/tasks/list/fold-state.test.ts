import {
    loadUnfolded,
    saveUnfolded,
    UNFOLDED_KEPT,
} from '@busypeople/app/pages/workspace/projects/tasks/list/fold-state';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('fold state', () => {
    let store: Map<string, string>;
    beforeEach(() => {
        store = new Map();
        vi.stubGlobal('localStorage', {
            getItem: (k: string) => store.get(k) ?? null,
            removeItem: (k: string) => store.delete(k),
            setItem: (k: string, v: string) => store.set(k, v),
        });
    });
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('keeps the unfolded parents per project', () => {
        saveUnfolded('p1', ['a', 'b']);
        saveUnfolded('p2', ['c']);
        expect(loadUnfolded('p1')).toEqual(['a', 'b']);
        expect(loadUnfolded('p2')).toEqual(['c']);
    });

    it('forgets a project with none unfolded', () => {
        saveUnfolded('p1', ['a']);
        saveUnfolded('p1', []);
        expect(store.size).toBe(0);
        expect(loadUnfolded('p1')).toEqual([]);
    });

    it('keeps the latest ones only', () => {
        const ids = Array.from({ length: UNFOLDED_KEPT + 5 }, (_, i) =>
            String(i),
        );
        saveUnfolded('p1', ids);
        const kept = loadUnfolded('p1');
        expect(kept).toHaveLength(UNFOLDED_KEPT);
        expect(kept[0]).toBe('5');
    });

    it('reads nothing from a broken or foreign value', () => {
        store.set('busypeople-tasks-unfolded:p1', '{not json');
        expect(loadUnfolded('p1')).toEqual([]);
        store.set('busypeople-tasks-unfolded:p1', '[1, "a", null]');
        expect(loadUnfolded('p1')).toEqual(['a']);
    });

    it('does nothing without a project or a storage', () => {
        saveUnfolded('', ['a']);
        expect(store.size).toBe(0);
        vi.stubGlobal('localStorage', undefined);
        expect(loadUnfolded('p1')).toEqual([]);
        expect(() => saveUnfolded('p1', ['a'])).not.toThrow();
    });
});
