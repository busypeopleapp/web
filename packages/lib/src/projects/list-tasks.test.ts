import { listProjectTasks } from '@busypeople/lib/projects/list-tasks';
import type { ProjectsApi } from '@busypeople/server/client/api';

import { describe, expect, it, vi } from 'vitest';

describe('listProjectTasks', () => {
    it('passes each named filter in its place', () => {
        const projectsIdTasksGet = vi.fn();
        const api = { projectsIdTasksGet } as unknown as ProjectsApi;
        listProjectTasks(api, 'w', 'p', {
            archived: true,
            archivedOnly: true,
            completedOnly: true,
            excludeClosed: true,
            hasLabel: ['priority'],
            hasLabelValue: ['area::api'],
            labels: 'tag::ci',
            milestone: ['m1'],
            range: 'items=0-9',
            sprint: ['current', '4'],
            status: ['s1'],
            subTasks: 'nested',
            subTasksCompleted: true,
            topLevelOnly: true,
            withMilestone: false,
            withSprint: true,
            withSubTasks: false,
        });
        const args = projectsIdTasksGet.mock.calls[0];
        expect(args.slice(0, 5)).toEqual([
            'w',
            'p',
            'items=0-9',
            undefined,
            true,
        ]);
        expect(args[8]).toEqual(['s1']);
        expect(args[10]).toEqual(['m1']);
        expect(args[11]).toBe(false);
        expect(args[12]).toEqual(['current', '4']);
        expect(args[13]).toBe(true);
        expect(args[14]).toBe('tag::ci');
        expect(args[15]).toEqual(['priority']);
        expect(args[16]).toEqual(['area::api']);
        expect(args[20]).toBe(true);
        expect(args[21]).toBe(true);
        expect(args[22]).toBe(false);
        expect(args[24]).toBe(true);
        expect(args[25]).toBe(true);
        expect(args[28]).toBe('nested');
        expect(args[29]).toBe(true);
        // The request options last, after every filter.
        expect(args).toHaveLength(31);
    });

    it('never sends nested subtasks with a parent (a 422)', () => {
        const projectsIdTasksGet = vi.fn();
        const api = { projectsIdTasksGet } as unknown as ProjectsApi;
        listProjectTasks(api, 'w', 'p', {
            parentTask: 't1',
            subTasks: 'nested',
            subTasksCompleted: true,
        });
        const args = projectsIdTasksGet.mock.calls[0];
        expect(args[3]).toBe('t1');
        expect(args[28]).toBeUndefined();
        expect(args[29]).toBeUndefined();
    });
});
