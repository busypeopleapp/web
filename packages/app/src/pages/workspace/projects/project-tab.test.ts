import {
    boardOfTab,
    boardTab,
    parseProjectTab,
    projectPath,
    projectTabHref,
    taskPath,
    taskShortPath,
} from '@busypeople/app/pages/workspace/projects/project-tab';

import { describe, expect, it } from 'vitest';

describe('parseProjectTab', () => {
    it('reads known tabs', () => {
        expect(parseProjectTab('kanban')).toBe('kanban');
        expect(parseProjectTab('calendar')).toBe('calendar');
        expect(parseProjectTab('tasks')).toBe('tasks');
        // The former Documents tab, stored before: the overview.
        expect(parseProjectTab('documents')).toBe('overview');
        expect(parseProjectTab('overview')).toBe('overview');
        expect(parseProjectTab('board:b1')).toBe('board:b1');
    });

    it('falls back to the overview', () => {
        expect(parseProjectTab(undefined)).toBe('overview');
        expect(parseProjectTab('board:')).toBe('overview');
        expect(parseProjectTab(42)).toBe('overview');
    });
});

describe('board tabs', () => {
    it('round-trips a board id', () => {
        expect(boardOfTab(boardTab('b1'))).toBe('b1');
        expect(boardOfTab('kanban')).toBeNull();
    });
});

describe('projectTabHref', () => {
    it('gives the URL of each tab', () => {
        expect(projectTabHref('p', 'overview')).toBe('/projects/p');
        expect(projectTabHref('p', 'kanban')).toBe('/projects/p/kanban');
        expect(projectTabHref('p', 'calendar')).toBe('/projects/p/calendar');
        expect(projectTabHref('p', 'tasks')).toBe('/projects/p/tasks');
        expect(projectTabHref('p', 'board:b1')).toBe('/projects/p/boards/b1');
    });

    it('encodes slugs', () => {
        expect(projectTabHref('a b', 'board:c/d')).toBe(
            '/projects/a%20b/boards/c%2Fd',
        );
    });
});

describe('projectPath', () => {
    it('builds project and task URLs', () => {
        expect(projectPath('p')).toBe('/projects/p');
        expect(projectPath('p', 'members')).toBe('/projects/p/members');
        expect(taskPath('p', 12)).toBe('/projects/p/tasks/12');
        expect(taskShortPath(12)).toBe('/tasks/12');
    });
});
