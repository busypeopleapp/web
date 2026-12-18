import type { Sprint } from '@busypeople/app/pages/workspace/projects/sprints/context';
import {
    formatDay,
    type ISprintSettings,
    sprintAt,
    sprintDates,
} from '@busypeople/lib/time/sprints';
import type { DateTime } from '@busypeople/lib/time/types';

/** Filter value of the current sprint, as the task list API takes it. */
export const CURRENT_SPRINT = 'current';

/** What is known of a sprint: always its dates, its counts when loaded. */
export interface ISprintInfo {
    endDate: string;
    number: number;
    startDate: string;
    /** Tasks planned in it; unknown for a sprint outside the loaded list. */
    tasksCount?: number;
}

/**
 * Sprint `n`, from the loaded list when it is there, else computed from the
 * settings (a sprint further ahead than the list).
 */
export function sprintInfo(
    n: number,
    sprints: Sprint[],
    settings: ISprintSettings | null,
): ISprintInfo | null {
    const loaded = sprints.find((s) => s.number === n);
    if (loaded) {
        return {
            endDate: loaded.end_date,
            number: n,
            startDate: loaded.start_date,
            tasksCount: loaded.tasks_count,
        };
    }
    if (!settings || n < 1) return null;
    const { end, start } = sprintDates(settings, n);
    return { endDate: formatDay(end), number: n, startDate: formatDay(start) };
}

/**
 * The sprint a task gets for a day picked in the calendar: the sprint the
 * day falls in. Null for a day in a closed sprint or before sprint 1.
 */
export function sprintForDay(
    day: DateTime,
    settings: ISprintSettings,
    currentNumber: number,
): number | null {
    const n = sprintAt(settings, day);
    return n >= Math.max(1, currentNumber) ? n : null;
}

/** First day a task can be planned on: the start of the current sprint. */
export function firstPlannableDay(
    settings: ISprintSettings,
    currentNumber: number,
): DateTime {
    return sprintDates(settings, Math.max(1, currentNumber)).start;
}

/** The sprint a new task gets by default: the one after the current one. */
export function defaultTaskSprint(currentNumber: number): number {
    return currentNumber + 1;
}

/** A sprint filter, as in the URL and the API. */
export interface ISprintFilter {
    /** Sprint numbers, or `current`: tasks of any of them. */
    sprints: string[];
    /** Only tasks with (true) or without (false) a sprint. */
    withSprint?: boolean;
}

/**
 * How a sprint filter is picked: every task, the current sprint (which
 * follows sprint closes), some sprints by number, or tasks with or without
 * a sprint (task list only).
 */
export type SprintFilterMode =
    'all' | 'current' | 'specific' | 'with' | 'without';

/** The mode showing a filter. */
export function sprintFilterMode(filter: ISprintFilter): SprintFilterMode {
    if (filter.withSprint === false) return 'without';
    if (filter.sprints.some((v) => v !== CURRENT_SPRINT)) return 'specific';
    if (filter.sprints.includes(CURRENT_SPRINT)) return 'current';
    if (filter.withSprint === true) return 'with';
    return 'all';
}

/**
 * The filter of a mode picked by the user. Switching to `specific` keeps
 * the numbers already picked (none at first: no filter until one is
 * checked).
 */
export function sprintFilterOf(
    mode: SprintFilterMode,
    previous: ISprintFilter,
): ISprintFilter {
    switch (mode) {
        case 'all':
            return { sprints: [] };
        case 'current':
            return { sprints: [CURRENT_SPRINT] };
        case 'specific':
            return {
                sprints: previous.sprints.filter((v) => v !== CURRENT_SPRINT),
            };
        case 'with':
            return { sprints: [], withSprint: true };
        case 'without':
            return { sprints: [], withSprint: false };
    }
}

/** Reads the sprint filter of board fields. */
export function boardSprintFilter(board: {
    current_sprint?: boolean;
    sprints?: number[];
}): string[] {
    return [
        ...(board.current_sprint ? [CURRENT_SPRINT] : []),
        ...(board.sprints ?? []).map(String),
    ];
}

/** Board fields of a sprint filter: `current` becomes `current_sprint`. */
export function boardSprintFields(filter: string[]): {
    current_sprint: boolean;
    sprints: number[];
} {
    return {
        current_sprint: filter.includes(CURRENT_SPRINT),
        sprints: [
            ...new Set(
                filter
                    .filter((v) => v !== CURRENT_SPRINT)
                    .map(Number)
                    .filter((n) => Number.isInteger(n) && n >= 1),
            ),
        ].sort((a, b) => a - b),
    };
}

/** Whether a URL value is a sprint filter value (`current` or a number). */
export function isSprintFilterValue(value: string): boolean {
    return value === CURRENT_SPRINT || /^[1-9]\d*$/.test(value);
}
