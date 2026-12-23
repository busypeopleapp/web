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
import type { IStatusesApi } from '@busypeople/app/pages/workspace/projects/statuses-api';
import { StatusesCard } from '@busypeople/app/pages/workspace/projects/statuses-card';
import { useTaskEdits } from '@busypeople/app/pages/workspace/projects/tasks/use-task-edits';
import type {
    ProjectsProjectOutput,
    ProjectsTaskOutput,
    StatusesrestStatusPatchBody,
    StatusesrestTaskStatusOutput,
} from '@busypeople/server/client/api';
import APIContext, { type IAPIValue } from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';

import { Toaster } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';

const PROJECT = '01a265b9-4b57-75c1-abf9-0c0cb6cca739';
const AT = '2026-01-01T00:00:00Z';

const status = (
    id: string,
    name: string,
    more: Partial<StatusesrestTaskStatusOutput> = {},
): StatusesrestTaskStatusOutput => ({
    after_statuses: [],
    completes: false,
    created_at: AT,
    from_todo: true,
    id,
    name,
    project: PROJECT,
    scope: 'project',
    updated_at: AT,
    ...more,
});

const doing = status('doing', 'Doing');
const done = status('done', 'Done', { completes: true });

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

const TASKS = [
    task(1, 'Write it', { status: 'doing' }),
    task(2, 'Shipped by its status', { completed_at: AT, status: 'done' }),
    task(3, 'Left open in Done', { status: 'done' }),
    task(4, 'Ticked in Doing', {
        completed_at: '2026-01-02T00:00:00Z',
        status: 'doing',
    }),
    task(5, 'Ticked in Todo', { completed_at: '2026-01-03T00:00:00Z' }),
];

/** Lists TASKS with the filters the board uses, by position in the client. */
const tasksGet = vi.fn((...args: unknown[]) => {
    const statuses = args[8] as string[] | undefined;
    const withStatus = args[9] as boolean | undefined;
    const completed = args[23] as boolean | undefined;
    const completedOnly = args[24] as boolean | undefined;
    const list = TASKS.filter(
        (t) =>
            (!statuses || statuses.includes(t.status ?? '')) &&
            (withStatus !== false || !t.status) &&
            (completedOnly ? !!t.completed_at : completed || !t.completed_at),
    );
    return Promise.resolve({ data: { list }, headers: {}, status: 200 });
});

/** What was saved, in order. */
const saves = vi.fn((_call: string, _body: unknown) => undefined);
const saved = (call: string, body: unknown) => {
    saves(call, body);
    return Promise.resolve({ data: TASKS[1] });
};

const api = {
    ...apiDefault,
    projects: {
        projectsIdTasksGet: tasksGet,
        projectsIdTasksTaskIdCompletedPut: (
            _w: string,
            _p: string,
            _t: string,
            body: unknown,
        ) => saved('completed', body),
        projectsIdTasksTaskIdPatch: (
            _w: string,
            _p: string,
            _t: string,
            body: unknown,
        ) => saved('patch', body),
        projectsIdTaskStatusesGet: () =>
            Promise.resolve({ data: { list: [doing, done] }, status: 200 }),
    },
} as unknown as IAPIValue;

const current: ICurrentProject = {
    project: { id: PROJECT, slug: 'web' } as ProjectsProjectOutput,
    projectId: PROJECT,
    setProject: () => undefined,
    slug: 'web',
    statusesRound: 0,
};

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
                <Toaster />
            </CurrentProjectContext.Provider>
        </APIContext.Provider>,
    );
}

beforeEach(() => {
    tasksGet.mockClear();
    saves.mockClear();
});

afterEach(() => {
    root?.unmount();
    host?.remove();
    root = null;
    host = null;
});

/** The names of the cards of a column, in order, ticked ones marked. */
const cards = (column: string) =>
    [...document.querySelectorAll(`section[aria-label="${column}"] li`)].map(
        (li) =>
            (li.querySelector('[data-slot="kanban-card-completed"]')
                ? '✓ '
                : '') +
            (TASKS.find((t) => li.textContent?.includes(t.name))?.name ?? ''),
    );

describe('a board with a status that completes', () => {
    it('keeps its completed tasks in its column, once', async () => {
        render(<KanbanView projectId={PROJECT} workspaceId="w" />);
        await vi.waitFor(() => {
            expect(cards('Doing')).toEqual(['Write it']);
            expect(cards('Done')).toEqual([
                '✓ Shipped by its status',
                'Left open in Done',
            ]);
            // The latest first, whatever their status.
            expect(cards('Completed')).toEqual([
                '✓ Ticked in Todo',
                '✓ Ticked in Doing',
            ]);
        });
        const ticked = document.querySelectorAll(
            '[data-slot="column-completes"]',
        );
        expect(ticked).toHaveLength(1);
        expect(ticked[0].closest('section')?.ariaLabel).toBe('Done');
    });

    it('leaves them in Completed when it is not shown', async () => {
        render(
            <KanbanView
                projectId={PROJECT}
                statuses={['doing']}
                workspaceId="w"
            />,
        );
        await vi.waitFor(() =>
            expect(cards('Completed')).toContain('✓ Shipped by its status'),
        );
        expect(
            document.querySelector('[data-slot="column-completes"]'),
        ).toBeNull();
    });
});

/** A task and the buttons changing its state, as its page does. */
function Edits({ task: shown }: { task: ProjectsTaskOutput }) {
    const edits = useTaskEdits({
        onChanged: () => undefined,
        projectId: PROJECT,
        statuses: [doing, done],
        task: shown,
        workspaceId: 'w',
    });
    return (
        <>
            <button type="button" onClick={() => void edits.saveStatus('done')}>
                To Done
            </button>
            <button type="button" onClick={() => void edits.reopen()}>
                Reopen
            </button>
            {edits.dialog}
        </>
    );
}

describe('a task moved to a status that completes', () => {
    it('changes its status alone, without open subtasks', async () => {
        render(<Edits task={TASKS[0]} />);
        await page.getByRole('button', { name: 'To Done' }).click();
        await vi.waitFor(() =>
            expect(saves.mock.calls).toEqual([['patch', { status: 'done' }]]),
        );
    });

    it('asks about its open subtasks, completed first', async () => {
        render(
            <Edits
                task={{
                    ...TASKS[0],
                    sub_tasks_count: 2,
                    sub_tasks_done_count: 0,
                }}
            />,
        );
        await page.getByRole('button', { name: 'To Done' }).click();
        await page.getByRole('button', { name: /^Complete all/ }).click();
        await vi.waitFor(() =>
            expect(saves.mock.calls).toEqual([
                ['completed', { completed: true, with_sub_tasks: true }],
                ['patch', { status: 'done' }],
            ]),
        );
    });

    it('is reopened in that status by Reopen', async () => {
        render(<Edits task={TASKS[1]} />);
        await page.getByRole('button', { name: 'Reopen' }).click();
        await vi.waitFor(() =>
            expect(saves.mock.calls).toEqual([
                ['completed', { completed: false }],
            ]),
        );
    });
});

describe('the statuses of a project', () => {
    const update = vi.fn((id: string, body: StatusesrestStatusPatchBody) =>
        Promise.resolve({
            data: status(id, 'Doing', {
                completes: !!body.completes,
                open_tasks: 3,
            }),
        }),
    );
    const statusesApi: IStatusesApi = {
        create: vi.fn(() => Promise.resolve({ data: doing })),
        owner: { project: PROJECT },
        remove: vi.fn(() => Promise.resolve()),
        update,
    };

    it('says how many tasks stay open once one completes', async () => {
        localStorage.setItem('use-visual-status-editor', 'false');
        // Narrow: the list of forms, not the graph.
        await page.viewport(800, 900);
        const onChanged = vi.fn();
        render(
            <StatusesCard
                api={statusesApi}
                description=""
                statuses={[doing]}
                onChanged={onChanged}
            />,
        );
        await page
            .getByRole('switch', { name: 'Completes the task' })
            .first()
            .click();
        await page.getByRole('button', { name: 'Save' }).click();
        await expect
            .element(page.getByText('3 tasks already in "Doing" stay open.'))
            .toBeVisible();
        expect(update).toHaveBeenCalledExactlyOnceWith(
            'doing',
            expect.objectContaining({ completes: true, name: 'Doing' }),
        );
        expect(onChanged).toHaveBeenCalledOnce();
    });
});
