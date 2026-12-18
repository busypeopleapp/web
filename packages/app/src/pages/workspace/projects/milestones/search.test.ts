import type { Milestone } from '@busypeople/app/pages/workspace/projects/milestones/context';
import { searchMilestones } from '@busypeople/app/pages/workspace/projects/milestones/search';

import { describe, expect, it } from 'vitest';

const milestone = (id: string, name: string, completed = false) =>
    ({
        completed_at: completed ? '2026-01-01T00:00:00Z' : undefined,
        id,
        name,
    }) as Milestone;

const milestones = [
    milestone('a', 'Version 1.0', true),
    milestone('b', 'Été release'),
    milestone('c', 'Version 2.0'),
    milestone('d', 'Beta'),
];

const ids = (list: Milestone[]) => list.map((m) => m.id);

describe('searchMilestones', () => {
    it('lists open milestones only by default', () => {
        expect(ids(searchMilestones(milestones, ''))).toEqual(['b', 'c', 'd']);
    });

    it('lists completed ones last when asked', () => {
        expect(
            ids(searchMilestones(milestones, '', { showCompleted: true })),
        ).toEqual(['b', 'c', 'd', 'a']);
    });

    it('matches every word, ignoring case and accents', () => {
        expect(ids(searchMilestones(milestones, 'ete'))).toEqual(['b']);
        expect(
            ids(
                searchMilestones(milestones, 'version 1', {
                    showCompleted: true,
                }),
            ),
        ).toEqual(['a']);
        expect(ids(searchMilestones(milestones, 'zzz'))).toEqual([]);
    });

    it('always lists kept milestones first', () => {
        expect(
            ids(searchMilestones(milestones, 'beta', { keep: ['a'] })),
        ).toEqual(['a', 'd']);
    });
});
