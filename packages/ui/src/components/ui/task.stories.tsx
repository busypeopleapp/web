import type {
    ProjectsApi,
    ProjectsTaskOutput,
} from '@busypeople/server/client/api';
import { Task } from '@busypeople/ui/components/task';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

function makeApi(
    handler: (
        workspaceId: string,
        projectId: string,
        taskId: string,
    ) => Promise<{ data: ProjectsTaskOutput }>,
): ProjectsApi {
    return {
        projectsIdTasksTaskIdGet: (
            workspaceId: string,
            projectId: string,
            taskId: string,
        ) => handler(workspaceId, projectId, taskId),
    } as unknown as ProjectsApi;
}

function makeTask(
    overrides: Partial<ProjectsTaskOutput> = {},
): ProjectsTaskOutput {
    return {
        comments_count: 0,
        created_at: '2026-04-01T00:00:00Z',
        created_via_app: null,
        id: 'task-1',
        labels: [],
        name: 'Ship the new dashboard',
        number: 12,
        position: 0,
        project: 'project-1',
        updated_at: '2026-04-01T00:00:00Z',
        updated_via_app: null,
        ...overrides,
    };
}

const meta: Meta<typeof Task> = {
    args: {
        projectId: 'project-1',
        workspaceId: 'workspace-1',
    },
    component: Task,
    tags: ['autodocs'],
    title: 'UI/Task',
};

export default meta;
type Story = StoryObj<typeof Task>;

export const Resolved: Story = {
    args: {
        api: makeApi((_w, _p, taskId) =>
            Promise.resolve({ data: makeTask({ id: taskId }) }),
        ),
        id: 'task-resolved',
    },
    play: async function ({ canvas }) {
        await waitFor(() => {
            expect(
                canvas.getByText('Ship the new dashboard'),
            ).toBeInTheDocument();
        });
        await expect(canvas.getByText('#12')).toBeInTheDocument();
    },
};

export const HoverCardShowsName: Story = {
    args: {
        api: makeApi((_w, _p, taskId) =>
            Promise.resolve({
                data: makeTask({
                    id: taskId,
                    name: 'Refactor the auth flow',
                }),
            }),
        ),
        id: 'task-hover-name',
    },
    play: async function ({ canvas, canvasElement }) {
        const trigger = await waitFor(() =>
            canvas.getByText('Refactor the auth flow'),
        );
        await userEvent.hover(trigger);
        const body = within(canvasElement.ownerDocument.body);
        await waitFor(() => {
            const nameEl = body
                .getAllByText('Refactor the auth flow')
                .find(
                    (el) => el.getAttribute('data-slot') === 'task-card-name',
                );
            expect(nameEl).toBeDefined();
        });
    },
};

export const SubtaskIndicator: Story = {
    args: {
        api: makeApi((_w, _p, taskId) =>
            Promise.resolve({
                data: makeTask({
                    id: taskId,
                    name: 'Add hover card to Task',
                    parent: {
                        id: 'parent-1',
                        name: 'Ship release 0.4',
                        number: 120,
                        sub_tasks_count: 3,
                        sub_tasks_done_count: 1,
                    },
                    parent_task: 'parent-1',
                }),
            }),
        ),
        id: 'task-subtask',
    },
    play: async function ({ canvas, canvasElement }) {
        const trigger = await waitFor(() =>
            canvas.getByText('Add hover card to Task'),
        );
        await userEvent.hover(trigger);
        const body = within(canvasElement.ownerDocument.body);
        await waitFor(() => {
            expect(
                body.getByText('in #120 Ship release 0.4'),
            ).toBeInTheDocument();
        });
    },
};

export const CompletedState: Story = {
    args: {
        api: makeApi((_w, _p, taskId) =>
            Promise.resolve({
                data: makeTask({
                    completed_at: '2026-05-01T00:00:00Z',
                    id: taskId,
                    name: 'Ship preview environments',
                }),
            }),
        ),
        id: 'task-completed',
    },
    play: async function ({ canvas, canvasElement }) {
        const trigger = await waitFor(() =>
            canvas.getByText('Ship preview environments'),
        );
        await userEvent.hover(trigger);
        const body = within(canvasElement.ownerDocument.body);
        await waitFor(() => {
            expect(body.getByText('Completed')).toBeInTheDocument();
        });
    },
};

export const ClosedState: Story = {
    args: {
        api: makeApi((_w, _p, taskId) =>
            Promise.resolve({
                data: makeTask({
                    closed: true,
                    completed_at: '2026-05-01T00:00:00Z',
                    id: taskId,
                    name: 'Drop the legacy importer',
                }),
            }),
        ),
        id: 'task-closed',
    },
    play: async function ({ canvas, canvasElement }) {
        const trigger = await waitFor(() =>
            canvas.getByText('Drop the legacy importer'),
        );
        await userEvent.hover(trigger);
        const body = within(canvasElement.ownerDocument.body);
        await waitFor(() => {
            expect(body.getByText('Closed')).toBeInTheDocument();
        });
        await expect(body.queryByText('Completed')).not.toBeInTheDocument();
    },
};

export const ArchivedState: Story = {
    args: {
        api: makeApi((_w, _p, taskId) =>
            Promise.resolve({
                data: makeTask({
                    archived_at: '2026-05-10T00:00:00Z',
                    completed_at: '2026-05-01T00:00:00Z',
                    id: taskId,
                    name: 'Drop the legacy migration',
                }),
            }),
        ),
        id: 'task-archived',
    },
    play: async function ({ canvas, canvasElement }) {
        const trigger = await waitFor(() =>
            canvas.getByText('Drop the legacy migration'),
        );
        await userEvent.hover(trigger);
        const body = within(canvasElement.ownerDocument.body);
        await waitFor(() => {
            expect(body.getByText('Archived')).toBeInTheDocument();
        });
    },
};

export const DueDateInHoverCard: Story = {
    args: {
        api: makeApi((_w, _p, taskId) =>
            Promise.resolve({
                data: makeTask({
                    due_date: '2026-06-15T00:00:00Z',
                    id: taskId,
                    name: 'Wire up the docs picker',
                }),
            }),
        ),
        id: 'task-due',
    },
    play: async function ({ canvas, canvasElement }) {
        const trigger = await waitFor(() =>
            canvas.getByText('Wire up the docs picker'),
        );
        await userEvent.hover(trigger);
        const body = within(canvasElement.ownerDocument.body);
        await waitFor(() => {
            const dueEl = canvasElement.ownerDocument.body.querySelector(
                '[data-slot="task-card-due-date"]',
            );
            expect(dueEl).not.toBeNull();
            expect(body.getByText(/Due /)).toBeInTheDocument();
        });
    },
};

export const Loading: Story = {
    args: {
        api: makeApi(() => new Promise(() => {})),
        id: 'task-loading',
    },
    play: async function ({ canvasElement }) {
        await waitFor(() => {
            expect(
                canvasElement.querySelector('[data-slot="task-loading"]'),
            ).not.toBeNull();
        });
    },
};

export const Unknown: Story = {
    args: {
        api: makeApi(() => Promise.reject(new Error('not found'))),
        id: 'task-unknown',
    },
    play: async function ({ canvas, canvasElement }) {
        await waitFor(() => {
            expect(canvas.getByText('Unknown task')).toBeInTheDocument();
        });
        const el = canvasElement.querySelector('[data-slot="task-unknown"]');
        await expect(el).not.toBeNull();
        await expect(el).toHaveClass('text-destructive/80');
    },
};
