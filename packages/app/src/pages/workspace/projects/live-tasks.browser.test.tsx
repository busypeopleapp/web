import { createRoot, type Root } from 'react-dom/client';
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router';

import { KanbanView } from '@busypeople/app/pages/workspace/projects/kanban/view';
import { ProjectLabelsContext } from '@busypeople/app/pages/workspace/projects/labels/context';
import { ProjectMilestonesContext } from '@busypeople/app/pages/workspace/projects/milestones/context';
import {
    CurrentProjectContext,
    type ICurrentProject,
} from '@busypeople/app/pages/workspace/projects/project-context';
import { ProjectSprintsContext } from '@busypeople/app/pages/workspace/projects/sprints/context';
import ProjectTasksList from '@busypeople/app/pages/workspace/projects/tasks/list';
import type { IRealtimeFrame } from '@busypeople/lib/realtime/client';
import type {
    ProjectsProjectOutput,
    ProjectsTaskOutput,
} from '@busypeople/server/client/api';
import APIContext, { type IAPIValue } from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import RealtimeContext, {
    type IRealtimeValue,
} from '@busypeople/ui/hooks/realtime/context';
import realtimeDefault from '@busypeople/ui/hooks/realtime/default';
import WorkspaceContext, {
    type IWorkspaceValue,
} from '@busypeople/ui/hooks/workspace/context';
import workspaceDefault from '@busypeople/ui/hooks/workspace/default';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';

const PROJECT = '01a265b9-4b57-75c1-abf9-0c0cb6cca739';
const AT = '2026-01-01T00:00:00Z';

const task = (
    number: number,
    name: string,
    more: Partial<ProjectsTaskOutput> = {},
): ProjectsTaskOutput => ({
    comments_count: 0,
    created_at: AT,
    created_via_app: null,
    id: `t${number}`,
    labels: [],
    name,
    number,
    position: number,
    project: PROJECT,
    updated_at: AT,
    updated_via_app: null,
    ...more,
});

/** The tasks of the server, the last created first. */
let tasks: ProjectsTaskOutput[] = [];

/**
 * Lists the open tasks, as the views ask, by position in the client. Like
 * the server, refuses more than 100 at once.
 */
const tasksGet = vi.fn((...args: unknown[]) => {
    const [from, to] = (args[2] as string)
        .slice('items='.length)
        .split('-')
        .map(Number);
    if (to - from + 1 > 100) return Promise.reject(new Error('422'));
    const completedOnly = args[24] as boolean | undefined;
    const all = tasks.filter((t) => !!t.completed_at === !!completedOnly);
    const list = all.slice(from, to + 1);
    return Promise.resolve({
        data: { list },
        headers: {
            'content-range': `items=${from}-${from + list.length - 1}/${all.length}`,
        },
        status: list.length === all.length ? 200 : 206,
    });
});

const taskGet = vi.fn((_w: string, _p: string, id: string) => {
    const found = tasks.find((t) => t.id === id);
    return found
        ? Promise.resolve({ data: found })
        : Promise.reject(
              Object.assign(new Error('404'), {
                  response: {
                      data: { message: 'Not found', type: 'NotFound' },
                      status: 404,
                  },
              }),
          );
});

const api = {
    ...apiDefault,
    projects: {
        projectsIdTasksGet: tasksGet,
        projectsIdTasksTaskIdGet: taskGet,
        projectsIdTaskStatusesGet: () =>
            Promise.resolve({ data: { list: [] }, status: 200 }),
    },
} as unknown as IAPIValue;

const listeners = new Set<(frame: IRealtimeFrame) => void>();
const realtime: IRealtimeValue = {
    ...realtimeDefault,
    subscribe: (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
    },
};

/** The server says that a task changed. */
const hear = (type: string, id: string) => {
    for (const listener of listeners) {
        listener({
            data: { data: { id }, project: PROJECT, type },
            type: 'project.event',
            workspace: 'w',
        } as IRealtimeFrame);
    }
};

const current: ICurrentProject = {
    project: { id: PROJECT, slug: 'web' } as ProjectsProjectOutput,
    projectId: PROJECT,
    setProject: () => undefined,
    slug: 'web',
    statusesRound: 0,
};
const workspace = {
    ...workspaceDefault,
    ready: true,
    workspace: { id: 'w', name: 'Acme', slug: 'acme' },
} as IWorkspaceValue;
const reload = () => undefined;

let root: null | Root = null;
let host: HTMLElement | null = null;

function render(element: React.ReactNode) {
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    const router = createMemoryRouter([
        {
            children: [{ element, index: true }],
            element: (
                <Outlet context={{ canAdmin: true, canEditTasks: true }} />
            ),
            path: '/',
        },
    ]);
    root.render(
        <APIContext.Provider value={api}>
            <WorkspaceContext.Provider value={workspace}>
                <RealtimeContext.Provider value={realtime}>
                    <CurrentProjectContext.Provider value={current}>
                        <ProjectLabelsContext.Provider
                            value={{ categories: [], loaded: true, reload }}
                        >
                            <ProjectMilestonesContext.Provider
                                value={{
                                    byId: new Map(),
                                    enabled: false,
                                    loaded: true,
                                    milestones: [],
                                    reload,
                                }}
                            >
                                <ProjectSprintsContext.Provider
                                    value={{
                                        current: undefined,
                                        currentNumber: 0,
                                        enabled: false,
                                        loaded: true,
                                        reload,
                                        settings: null,
                                        sprints: [],
                                        upcoming: [],
                                    }}
                                >
                                    <RouterProvider router={router} />
                                </ProjectSprintsContext.Provider>
                            </ProjectMilestonesContext.Provider>
                        </ProjectLabelsContext.Provider>
                    </CurrentProjectContext.Provider>
                </RealtimeContext.Provider>
            </WorkspaceContext.Provider>
        </APIContext.Provider>,
    );
}

/** The tasks shown, in order. */
const shown = () => {
    const text = host?.textContent ?? '';
    return ['First', 'Second', 'Third', 'Ticked']
        .filter((name) => text.includes(name))
        .sort((a, b) => text.indexOf(a) - text.indexOf(b));
};
const shows = (...names: string[]) =>
    vi.waitFor(() => expect(shown()).toEqual(names), { timeout: 5000 });
/** Longer than a burst is gathered for, and its reads. */
const settle = () => new Promise((done) => setTimeout(done, 700));

beforeEach(async () => {
    await page.viewport(1200, 900);
    tasks = [task(1, 'First')];
    tasksGet.mockClear();
    taskGet.mockClear();
});

afterEach(() => {
    root?.unmount();
    host?.remove();
    root = null;
    host = null;
});

describe.each([
    ['board', <KanbanView key="b" projectId={PROJECT} workspaceId="w" />],
    ['list', <ProjectTasksList key="l" />],
])('the %s, live', (_, view) => {
    it('shows the tasks created elsewhere, read once for a burst', async () => {
        render(view);
        await shows('First');
        await settle();
        tasksGet.mockClear();
        tasks = [task(3, 'Third'), task(2, 'Second'), ...tasks];
        hear('task.created', 't2');
        hear('task.created', 't3');
        await shows('Third', 'Second', 'First');
        expect(tasksGet).toHaveBeenCalledOnce();
    });

    it('takes a deleted task off, and shows a changed one', async () => {
        tasks = [task(2, 'Second'), ...tasks];
        render(view);
        await shows('Second', 'First');
        tasks = [task(1, 'Third')];
        hear('task.deleted', 't2');
        hear('task.updated', 't1');
        await shows('Third');
    });
});

describe('the list, live', () => {
    it('leaves out a task that its filters hide', async () => {
        render(<ProjectTasksList />);
        await shows('First');
        tasks = [task(2, 'Ticked', { completed_at: AT }), ...tasks];
        hear('task.created', 't2');
        await settle();
        expect(shown()).toEqual(['First']);
        // Reopened: it matches now.
        tasks = [task(2, 'Second'), task(1, 'First')];
        hear('task.updated', 't2');
        await shows('Second', 'First');
    });
});

describe('the board, live', () => {
    it('waits for the end of a drag', async () => {
        render(<KanbanView projectId={PROJECT} workspaceId="w" />);
        await shows('First');
        const card = page.getByText('First').element();
        const press = (type: string, x: number, on: EventTarget) =>
            on.dispatchEvent(
                new PointerEvent(type, {
                    bubbles: true,
                    button: 0,
                    clientX: x,
                    clientY: 200,
                    isPrimary: true,
                }),
            );
        press('pointerdown', 100, card);
        press('pointermove', 120, document);
        await vi.waitFor(() =>
            expect(page.getByText('First').elements()).toHaveLength(2),
        );
        tasks = [task(2, 'Second'), ...tasks];
        hear('task.created', 't2');
        await settle();
        expect(shown()).not.toContain('Second');
        await userEvent.keyboard('{Escape}');
        await shows('Second', 'First');
    });
});

describe('a long column of the board', () => {
    it('shows more than the 100 tasks the server gives at once', async () => {
        tasks = Array.from({ length: 130 }, (_, i) => task(i + 1, `N${i + 1}`));
        render(<KanbanView projectId={PROJECT} workspaceId="w" />);
        const cards = () =>
            document.querySelectorAll('section[aria-label] li').length;
        for (const count of [20, 40, 60, 80, 100, 120]) {
            await vi.waitFor(() => expect(cards()).toBe(count));
            await page.getByRole('button', { name: 'Show more' }).click();
        }
        await vi.waitFor(() => expect(cards()).toBe(130));
        expect(
            page.getByRole('button', { name: 'Show more' }).elements(),
        ).toHaveLength(0);
    });
});
