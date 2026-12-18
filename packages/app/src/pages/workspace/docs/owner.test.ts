import {
    findDescriptionOwner,
    TASK_PAGE,
} from '@busypeople/app/pages/workspace/docs/owner';

import { describe, expect, it, vi } from 'vitest';

/** `count` tasks numbered from 1, the one at `index` owning `doc`. */
const tasksOf = (count: number, index: number, doc: string) =>
    Array.from({ length: count }, (_, i) => ({
        description_document: i === index ? doc : `other-${i}`,
        number: i + 1,
    }));

type Task = { description_document: string; number: number };

/** An answer holding `list`, all of them (`200`). */
const whole = (list: Task[]) => ({ data: { list }, status: 200 });

/**
 * Serves pages of `all` from a range header, as the server does: a `206`
 * with its `Content-Range`, a `416` past the last one.
 */
const pager = (all: Task[]) => async (range: string) => {
    const [start = 0, end = 0] = range
        .replace('items=', '')
        .split('-')
        .map(Number);
    if (start >= all.length && all.length > 0) {
        throw new Error('416 Range Not Satisfiable');
    }
    const list = all.slice(start, end + 1);
    const last = start + list.length - 1;
    return {
        data: { list },
        headers: {
            'content-range': list.length
                ? `items ${start}-${last}/${all.length}`
                : `items */${all.length}`,
        },
        status: 206,
    };
};

describe('findDescriptionOwner', () => {
    it('finds a milestone among the project’s', async () => {
        const deps = {
            milestones: async () => [
                { description_document: 'x', id: 'm1' },
                { description_document: 'd1', id: 'm2' },
            ],
            tasks: vi.fn(),
        };
        await expect(
            findDescriptionOwner(deps, 'd1', 'milestone_description', 'Beta'),
        ).resolves.toEqual({ id: 'm2', kind: 'milestone' });
        expect(deps.tasks).not.toHaveBeenCalled();
    });

    it('finds a task by its name first', async () => {
        const tasks = vi.fn(async () =>
            whole([{ description_document: 'd1', number: 42 }]),
        );
        await expect(
            findDescriptionOwner(
                { milestones: async () => [], tasks },
                'd1',
                'task_description',
                ' Fix login ',
            ),
        ).resolves.toEqual({ kind: 'task', number: 42 });
        expect(tasks).toHaveBeenCalledWith(
            `items=0-${TASK_PAGE - 1}`,
            'Fix login',
        );
    });

    it('then reads every page of tasks', async () => {
        const all = tasksOf(TASK_PAGE + 10, TASK_PAGE + 3, 'd1');
        const tasks = vi.fn(async (range: string, name?: string) =>
            name ? whole([]) : pager(all)(range),
        );
        await expect(
            findDescriptionOwner(
                { milestones: async () => [], tasks },
                'd1',
                'task_description',
                'Renamed',
            ),
        ).resolves.toEqual({ kind: 'task', number: TASK_PAGE + 4 });
    });

    it('stops at the last page when the tasks fill it exactly', async () => {
        const tasks = vi.fn(pager(tasksOf(TASK_PAGE * 2, -1, 'd1')));
        await expect(
            findDescriptionOwner(
                { milestones: async () => [], tasks },
                'd1',
                'task_description',
                '',
            ),
        ).resolves.toBeNull();
        // Two pages, no third range past the last task.
        expect(tasks).toHaveBeenCalledTimes(2);
    });

    it('gives up when nothing owns it, or for a page', async () => {
        const tasks = pager(tasksOf(5, -1, 'd1'));
        await expect(
            findDescriptionOwner(
                { milestones: async () => [], tasks },
                'd1',
                'task_description',
                '',
            ),
        ).resolves.toBeNull();
        await expect(
            findDescriptionOwner(
                { milestones: async () => [], tasks },
                'd1',
                'page',
                'Specs',
            ),
        ).resolves.toBeNull();
    });
});
