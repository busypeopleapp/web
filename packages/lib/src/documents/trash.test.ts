import {
    daysBeforePurge,
    purgeBatches,
    trashDescendants,
    trashTree,
} from '@busypeople/lib/documents/trash';

import { describe, expect, it } from 'vitest';

const NOW = Date.parse('2026-11-30T12:00:00Z');

describe('daysBeforePurge', () => {
    it('counts the whole days left', () => {
        expect(daysBeforePurge('2026-11-30T12:00:00Z', 30, NOW)).toBe(30);
        expect(daysBeforePurge('2026-11-01T18:00:00Z', 30, NOW)).toBe(2);
    });

    it('is 0 once due, null for a date it cannot read', () => {
        expect(daysBeforePurge('2026-10-01T00:00:00Z', 30, NOW)).toBe(0);
        expect(daysBeforePurge('soon', 30, NOW)).toBeNull();
    });
});

describe('purgeBatches', () => {
    it('cuts pages and folders in calls of a few of each', () => {
        expect(purgeBatches(['d1', 'd2', 'd3'], ['f1'], 2)).toEqual([
            { documents: ['d1', 'd2'], folders: ['f1'] },
            { documents: ['d3'], folders: [] },
        ]);
    });

    it('makes no call for nothing', () => {
        expect(purgeBatches([], [])).toEqual([]);
    });
});

describe('trashTree', () => {
    const entries = [
        { id: 'd1', kind: 'document' as const, parent: 'f1' },
        { id: 'f1', kind: 'folder' as const, parent: null },
        { id: 'd2', kind: 'document' as const, parent: 'elsewhere' },
        { id: 'f2', kind: 'folder' as const, parent: 'f1' },
        { id: 'd3', kind: 'document' as const, parent: 'f2' },
    ];

    it('puts what a trashed folder held under it', () => {
        expect(
            trashTree(entries).map((p) => [p.entry.id, p.depth, p.under]),
        ).toEqual([
            ['f1', 0, null],
            ['d1', 1, 'f1'],
            ['f2', 1, 'f1'],
            ['d3', 2, 'f2'],
            ['d2', 0, null],
        ]);
    });

    it('finds what goes with a folder, at any depth', () => {
        expect(
            trashDescendants(trashTree(entries), 'f1').map((e) => e.id),
        ).toEqual(['d1', 'f2', 'd3']);
    });
});
