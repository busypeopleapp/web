import {
    defaultWidgetConfig,
    isProjectWidget,
    rangeTotal,
    widgetConfig,
    widgetRange,
    widgetSettings,
    widgetTaskQuery,
} from '@busypeople/lib/documents/widgets';

import { describe, expect, it } from 'vitest';

describe('widgetTaskQuery', () => {
    it('sends nothing for no filter', () => {
        expect(widgetTaskQuery()).toEqual({});
        expect(widgetTaskQuery({ assignee: [], status: null })).toEqual({});
    });

    it('maps lists, sprints and the assigned flag', () => {
        expect(
            widgetTaskQuery({
                assigned: false,
                assignee: ['u1'],
                milestone: ['m1'],
                sprint: [3, 'current'],
                status: ['s1', 's2'],
            }),
        ).toEqual({
            assigned: false,
            assignee: ['u1'],
            milestone: ['m1'],
            sprint: ['3', 'current'],
            status: ['s1', 's2'],
        });
    });

    it('sends its label filter', () => {
        expect(widgetTaskQuery({ labels: 'priority::high' })).toEqual({
            labels: 'priority::high',
        });
    });

    it('reads an old tag filter as any of those labels', () => {
        const names = new Map([
            ['t1', { category: 'tag', value: 'ci' }],
            ['t2', { category: 'tag', value: 'web' }],
            ['p1', { category: 'priority', value: 'high' }],
        ]);
        expect(widgetTaskQuery({ tag: ['t1', 't2'] }, names)).toEqual({
            labels: 'tag::[ci, web]',
        });
        expect(widgetTaskQuery({ tag: ['t1', 'p1', 'gone'] }, names)).toEqual({
            labels: 'tag::[ci] or priority::[high]',
        });
        // Labels set: they win.
        expect(widgetTaskQuery({ labels: 'a::b', tag: ['t1'] }, names)).toEqual(
            { labels: 'a::b' },
        );
        // The names not known (yet): not sent.
        expect(widgetTaskQuery({ tag: ['t1'] })).toEqual({});
    });

    it('maps due dates to the start and end of the day, or none', () => {
        expect(
            widgetTaskQuery({
                due: { after: '2026-12-01', before: '2026-12-31' },
            }),
        ).toEqual({
            dueAfter: '2026-12-01T00:00:00Z',
            dueBefore: '2026-12-31T23:59:59Z',
        });
        expect(widgetTaskQuery({ due: 'none' })).toEqual({ withDue: false });
    });

    it('shows or only shows completed tasks when asked', () => {
        expect(widgetTaskQuery({ completed: 'show' })).toEqual({
            completed: true,
        });
        expect(widgetTaskQuery({ completed: 'only' })).toEqual({
            completedOnly: true,
        });
        expect(widgetTaskQuery({ completed: 'hide' })).toEqual({});
    });
});

describe('defaultWidgetConfig', () => {
    it('gives each kind what the server takes', () => {
        expect(defaultWidgetConfig('project.card')).toEqual({});
        expect(defaultWidgetConfig('project.taskCounts')).toEqual({
            groupBy: 'status',
        });
        expect(defaultWidgetConfig('task.taskList')).toMatchObject({
            limit: 10,
        });
    });
});

describe('widgetRange', () => {
    it('keeps between 1 and 50 tasks', () => {
        expect(widgetRange(undefined)).toBe('items=0-9');
        expect(widgetRange(0)).toBe('items=0-0');
        expect(widgetRange(200)).toBe('items=0-49');
    });
});

describe('rangeTotal', () => {
    it('reads the total after the slash', () => {
        expect(rangeTotal({ 'content-range': 'items 0-9/42' }, 0)).toBe(42);
        expect(rangeTotal({}, 3)).toBe(3);
    });
});

describe('isProjectWidget', () => {
    it('tells project widgets from task ones', () => {
        expect(isProjectWidget('project.card')).toBe(true);
        expect(isProjectWidget('task.progress')).toBe(false);
    });
});

describe('widgetConfig', () => {
    const settings = widgetSettings({});

    it('keeps only what each kind takes', () => {
        expect(widgetConfig('project.card', settings)).toEqual({});
        expect(widgetConfig('task.progress', settings)).toEqual({});
        expect(
            widgetConfig('project.progress', { ...settings, by: 'milestones' }),
        ).toEqual({ by: 'milestones' });
        expect(widgetConfig('project.taskCounts', settings)).toEqual({
            filter: { completed: 'hide' },
            groupBy: 'status',
        });
    });

    it('bounds a list and keeps its columns in order, its filter kept', () => {
        expect(
            widgetConfig(
                'project.taskList',
                {
                    ...settings,
                    columns: ['due', 'status'],
                    completed: 'show',
                    limit: 99,
                },
                { filter: { assignee: ['u1'] } },
            ),
        ).toEqual({
            columns: ['status', 'due'],
            filter: { assignee: ['u1'], completed: 'show' },
            limit: 50,
            order: 'position',
            orderDesc: false,
        });
    });
});

describe('widgetSettings', () => {
    it('fills in defaults and reads what is set', () => {
        expect(widgetSettings({})).toMatchObject({
            by: 'tasks',
            completed: 'hide',
            groupBy: 'status',
            limit: 10,
            order: 'position',
        });
        expect(
            widgetSettings({
                filter: { completed: 'only' },
                groupBy: 'assignee',
                limit: 5,
            }),
        ).toMatchObject({ completed: 'only', groupBy: 'assignee', limit: 5 });
    });
});

describe('widgets saved with tags', () => {
    const names = new Map([
        ['t1', { category: 'tag', value: 'ci' }],
        ['t2', { category: 'tag', value: 'web' }],
    ]);

    it('read the tags column as labels', () => {
        expect(widgetSettings({ columns: ['status', 'tags'] }).columns).toEqual(
            ['status', 'labels'],
        );
    });

    it('turn their tag filter into labels once the names are known', () => {
        const previous = { filter: { completed: 'hide', tag: ['t1', 't2'] } };
        const settings = widgetSettings(previous);
        expect(
            widgetConfig('project.taskList', settings, previous, names).filter,
        ).toEqual({ completed: 'hide', labels: 'tag::[ci, web]' });
        // Not known yet: kept as it is.
        expect(
            widgetConfig('project.taskList', settings, previous).filter,
        ).toEqual({ completed: 'hide', tag: ['t1', 't2'] });
        // None left (deleted since): dropped.
        expect(
            widgetConfig(
                'project.taskList',
                settings,
                { filter: { tag: ['gone'] } },
                names,
            ).filter,
        ).toEqual({ completed: 'hide' });
    });
});
