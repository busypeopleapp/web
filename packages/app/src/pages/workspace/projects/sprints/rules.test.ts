import type { Sprint } from '@busypeople/app/pages/workspace/projects/sprints/context';
import {
    boardSprintFields,
    boardSprintFilter,
    defaultTaskSprint,
    firstPlannableDay,
    isSprintFilterValue,
    sprintFilterMode,
    sprintFilterOf,
    sprintForDay,
    sprintInfo,
} from '@busypeople/app/pages/workspace/projects/sprints/rules';
import { formatDay, parseDay } from '@busypeople/lib/time/sprints';

import { describe, expect, it } from 'vitest';

// 2026-11-02 is a Monday.
const settings = { beginDate: '2026-11-02', lengthDays: 7 };

const sprint = (n: number, current = 3): Sprint => ({
    closed: n < current,
    current: n === current,
    done_tasks_count: 0,
    end_date: formatDay(parseDay('2026-11-08').plus({ days: (n - 1) * 7 })),
    number: n,
    start_date: formatDay(parseDay('2026-11-02').plus({ days: (n - 1) * 7 })),
    tasks_count: n,
});

describe('sprintInfo', () => {
    it('uses the loaded sprint and its counts', () => {
        expect(sprintInfo(2, [sprint(1), sprint(2)], settings)).toEqual({
            endDate: '2026-11-15',
            number: 2,
            startDate: '2026-11-09',
            tasksCount: 2,
        });
    });

    it('computes a sprint outside the list', () => {
        expect(sprintInfo(10, [sprint(1)], settings)).toEqual({
            endDate: '2027-01-10',
            number: 10,
            startDate: '2027-01-04',
        });
    });

    it('knows nothing without settings or before sprint 1', () => {
        expect(sprintInfo(10, [], null)).toBeNull();
        expect(sprintInfo(0, [], settings)).toBeNull();
    });
});

describe('sprintForDay', () => {
    it('gives the sprint of the day', () => {
        expect(sprintForDay(parseDay('2026-11-18'), settings, 3)).toBe(3);
        expect(sprintForDay(parseDay('2026-12-01'), settings, 3)).toBe(5);
    });

    it('refuses closed sprints and days before sprint 1', () => {
        expect(sprintForDay(parseDay('2026-11-15'), settings, 3)).toBeNull();
        expect(sprintForDay(parseDay('2026-10-30'), settings, 1)).toBeNull();
    });

    it('starts planning at the current sprint', () => {
        expect(formatDay(firstPlannableDay(settings, 3))).toBe('2026-11-16');
    });

    it('plans new tasks in the next sprint', () => {
        expect(defaultTaskSprint(3)).toBe(4);
    });
});

describe('board sprint filter', () => {
    it('reads current and numbers', () => {
        expect(
            boardSprintFilter({ current_sprint: true, sprints: [4, 2] }),
        ).toEqual(['current', '4', '2']);
        expect(boardSprintFilter({})).toEqual([]);
    });

    it('writes current_sprint and sorted unique numbers', () => {
        expect(boardSprintFields(['4', 'current', '2', '4'])).toEqual({
            current_sprint: true,
            sprints: [2, 4],
        });
        expect(boardSprintFields([])).toEqual({
            current_sprint: false,
            sprints: [],
        });
    });

    it.each([
        ['current', true],
        ['4', true],
        ['0', false],
        ['04', false],
        ['x', false],
    ])('accepts %j as a filter value: %j', (v, ok) => {
        expect(isSprintFilterValue(v)).toBe(ok);
    });
});

describe('sprint filter modes', () => {
    it.each([
        [{ sprints: [] }, 'all'],
        [{ sprints: ['current'] }, 'current'],
        [{ sprints: ['2', '3'] }, 'specific'],
        [{ sprints: ['current', '3'] }, 'specific'],
        [{ sprints: [], withSprint: true }, 'with'],
        [{ sprints: [], withSprint: false }, 'without'],
    ] as const)('shows %j as %s', (filter, mode) => {
        expect(
            sprintFilterMode({ ...filter, sprints: [...filter.sprints] }),
        ).toBe(mode);
    });

    it('builds the filter of a mode', () => {
        const previous = { sprints: ['current', '3'] };
        expect(sprintFilterOf('all', previous)).toEqual({ sprints: [] });
        expect(sprintFilterOf('current', previous)).toEqual({
            sprints: ['current'],
        });
        expect(sprintFilterOf('specific', previous)).toEqual({
            sprints: ['3'],
        });
        expect(sprintFilterOf('without', previous)).toEqual({
            sprints: [],
            withSprint: false,
        });
    });
});
