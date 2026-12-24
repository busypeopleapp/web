import { type ComponentType, useState } from 'react';

import type { ProjectsApi } from '@busypeople/server/client/api';
import {
    type IRichTextEditorProps,
    RichTextEditor,
    type RichTextEditorValue,
} from '@busypeople/ui/components/rich-text-editor';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import ReferencesContext from '@busypeople/ui/hooks/references/context';
import referencesDefault from '@busypeople/ui/hooks/references/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';
import { cn } from '@busypeople/ui/lib/utils';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

const TASKS = [
    {
        assignee: 'u1',
        completed_at: null,
        id: 't1',
        labels: [],
        milestone: 'm1',
        name: 'Specs',
        number: 1,
        status: 's1',
    },
    {
        assignee: 'u1',
        completed_at: null,
        id: 't2',
        labels: [],
        milestone: null,
        name: 'Design',
        number: 2,
        status: 's1',
    },
    {
        assignee: null,
        completed_at: null,
        id: 't3',
        labels: [],
        milestone: 'm1',
        name: 'Build',
        number: 3,
        status: 's2',
    },
    {
        assignee: 'u2',
        completed_at: '2026-11-01',
        id: 't4',
        labels: [],
        milestone: null,
        name: 'Kick-off',
        number: 4,
        status: 's2',
    },
];

/** The project's tasks, as the route filters them (completed, or only). */
const listTasks = async (...args: unknown[]) => {
    const completed = args[23] === true;
    const completedOnly = args[24] === true;
    const list = TASKS.filter((t) =>
        completedOnly ? t.completed_at : completed || !t.completed_at,
    );
    return {
        data: { list },
        headers: {
            'content-range': `items 0-${list.length - 1}/${list.length}`,
        },
    };
};
const tasksGet = fn(listTasks);
const tasksByNumber = fn(async () => ({
    data: { id: 't1', name: 'Specs', number: 1, project: 'p1' },
}));

const projectsApi = {
    projectsIdLabelsGet: async () => ({ data: { list: [] } }),
    projectsIdMilestonesGet: async () => ({
        data: { list: [{ completed_at: null, id: 'm1', name: 'Beta' }] },
    }),
    projectsIdTasksGet: tasksGet,
    projectsIdTaskStatusesGet: async () => ({
        data: {
            list: [
                { id: 's1', name: 'To do' },
                { id: 's2', name: 'Done' },
            ],
        },
    }),
    projectsMyGet: async () => ({
        data: { list: [{ id: 'p1', name: 'Website' }] },
    }),
    projectsTasksByNumberNumberGet: tasksByNumber,
} as unknown as ProjectsApi;

const withServices = (Story: ComponentType) => {
    tasksGet.mockClear();
    return (
        <APIContext.Provider
            value={{ ...apiDefault, projects: projectsApi, ready: true }}
        >
            <WorkspaceContext.Provider
                value={{ ready: true, workspace: { id: 'w1' } as Workspace }}
            >
                <ReferencesContext.Provider
                    value={{
                        ...referencesDefault,
                        active: true,
                        get: ((kind: string, id: string) =>
                            kind === 'project'
                                ? { name: 'Website', slug: 'website' }
                                : kind === 'task'
                                  ? { name: 'Specs', number: 1, project: 'p1' }
                                  : kind === 'member'
                                    ? {
                                          first_name:
                                              id === 'u1' ? 'Ada' : 'Alan',
                                      }
                                    : undefined) as typeof referencesDefault.get,
                    }}
                >
                    <div className={cn('w-160')}>
                        <Story />
                    </div>
                </ReferencesContext.Provider>
            </WorkspaceContext.Provider>
        </APIContext.Provider>
    );
};

const meta: Meta<typeof RichTextEditor> = {
    args: { files: false, onChange: fn(), profile: 'page', value: null },
    component: RichTextEditor,
    decorators: [withServices],
    title: 'UI/RichTextEditor/Widgets',
};

export default meta;
type Story = StoryObj<typeof RichTextEditor>;

/** A page of one widget. */
const widgetDoc = (
    kind: string,
    config: Record<string, unknown> = {},
    target = 'p1',
): RichTextEditorValue => ({
    content: [{ attrs: { config, kind, target }, type: 'widget' }],
    type: 'doc',
});

const Harness = ({
    initialValue,
    onChange,
    ...rest
}: Omit<IRichTextEditorProps, 'onChange' | 'value'> & {
    initialValue: RichTextEditorValue | null;
    onChange?: IRichTextEditorProps['onChange'];
}) => {
    const [value, setValue] = useState(initialValue);
    return (
        <RichTextEditor
            {...rest}
            value={value}
            onChange={(doc) => {
                setValue(doc);
                onChange?.(doc);
            }}
        />
    );
};

const widget = (canvasElement: HTMLElement) =>
    within(
        canvasElement.querySelector(
            '[data-slot="rich-text-editor-widget"]',
        ) as HTMLElement,
    );

/** A project's progress: its done tasks out of all. */
export const ProjectProgress: Story = {
    play: async ({ canvasElement }) => {
        await waitFor(() =>
            expect(
                widget(canvasElement).getByText('1 of 4 done (25%)'),
            ).toBeInTheDocument(),
        );
    },
    render: (args) => (
        <Harness
            {...args}
            initialValue={widgetDoc('project.progress', { by: 'tasks' })}
        />
    ),
};

/** Task counts by status, the open tasks only by default. */
export const TaskCountsByStatus: Story = {
    play: async ({ canvasElement }) => {
        const w = await waitFor(() => {
            const found = widget(canvasElement);
            expect(found.getByText('To do')).toBeInTheDocument();
            return found;
        });
        const rows = w.getAllByRole('listitem').map((li) => li.textContent);
        await expect(rows).toEqual(['To do2', 'Done1']);
    },
    render: (args) => (
        <Harness
            {...args}
            initialValue={widgetDoc('project.taskCounts', {
                filter: { completed: 'hide' },
                groupBy: 'status',
            })}
        />
    ),
};

/** More tasks than the server gives at once (100): read page by page. */
export const TaskCountsPastOnePage: Story = {
    beforeEach: () => {
        tasksGet.mockImplementation(async (...args: unknown[]) => {
            const [from, to] = String(args[2])
                .slice('items='.length)
                .split('-')
                .map(Number);
            if (to - from + 1 > 100) throw new Error('Invalid range');
            const list = Array.from(
                { length: Math.min(to + 1, 230) - from },
                (_, i) => ({ ...TASKS[0], id: `n${from + i}` }),
            );
            return {
                data: { list },
                headers: {
                    'content-range': `items=${from}-${from + list.length - 1}/230`,
                },
            };
        });
        return () => tasksGet.mockImplementation(listTasks);
    },
    play: async ({ canvasElement }) => {
        await waitFor(() =>
            expect(
                widget(canvasElement)
                    .getAllByRole('listitem')
                    .map((li) => li.textContent),
            ).toEqual(['To do230']),
        );
    },
    render: TaskCountsByStatus.render,
};

/** A task list: its tasks, with the columns asked for. */
export const TaskList: Story = {
    play: async ({ canvasElement }) => {
        await waitFor(() =>
            expect(
                canvasElement.querySelectorAll(
                    '[data-slot="rich-text-editor-widget-task"]',
                ),
            ).toHaveLength(3),
        );
        await expect(widget(canvasElement).getAllByText('To do')).toHaveLength(
            2,
        );
    },
    render: (args) => (
        <Harness
            {...args}
            initialValue={widgetDoc('project.taskList', {
                columns: ['status', 'assignee'],
                limit: 10,
            })}
        />
    ),
};

/** What the reader can't see: "no access", nothing else. */
export const NoAccess: Story = {
    beforeEach: () => {
        tasksGet.mockRejectedValueOnce({
            response: {
                data: { message: 'Forbidden', type: 'Forbidden' },
                status: 403,
            },
        });
    },
    play: async ({ canvas }) => {
        await canvas.findByText("You don't have access to this project.");
    },
    render: (args) => (
        <Harness
            {...args}
            initialValue={widgetDoc('project.taskList', { limit: 5 })}
        />
    ),
};

/** `/widget`: a task card, the task found by its number. */
export const InsertTaskCard: Story = {
    play: async ({ args, canvasElement }) => {
        const editable = canvasElement.querySelector('.tiptap') as HTMLElement;
        await userEvent.click(editable);
        await userEvent.keyboard('/widget');
        await waitFor(() =>
            expect(
                canvasElement.ownerDocument.querySelector(
                    '[data-slot="rich-text-editor-slash-menu"] [role="option"]',
                ),
            ).toHaveTextContent('Widget'),
        );
        await userEvent.keyboard('{Enter}');
        const dialog = await waitFor(() => {
            const found = canvasElement.ownerDocument.querySelector(
                '[data-slot="rich-text-editor-widget-dialog"]',
            ) as HTMLElement | null;
            expect(found).not.toBeNull();
            return within(found!);
        });

        // Shows: a task card. The editor's menu just closed leaves the
        // page without pointer events for a moment: not checked here.
        const user = userEvent.setup({ pointerEventsCheck: 0 });
        const shows = dialog.getByRole('combobox', { name: 'Shows' });
        await user.click(shows);
        await user.click(
            await within(canvasElement.ownerDocument.body).findByRole(
                'option',
                { name: 'Task card' },
            ),
        );
        // The list closed gives its button the focus back: typed before,
        // the text would go there.
        await waitFor(() => expect(shows).toHaveFocus());
        const body = within(canvasElement.ownerDocument.body);
        // Found by its number, picked.
        const task = await body.findByLabelText('Task');
        await user.type(task, '#1');
        await expect(task).toHaveValue('#1');
        await user.click(
            await body.findByRole('option', { name: /#1\s*Specs/ }),
        );
        await user.click(await body.findByRole('button', { name: 'Insert' }));

        await waitFor(() => {
            const block = (args.onChange as ReturnType<typeof fn>).mock.calls
                .at(-1)?.[0]
                ?.content?.find((n: { type: string }) => n.type === 'widget');
            expect(block?.attrs).toMatchObject({
                config: {},
                kind: 'task.card',
                target: 't1',
            });
        });
        await expect(tasksByNumber).toHaveBeenCalledWith('w1', 1);
    },
    render: (args) => <Harness {...args} initialValue={null} />,
};

/** Tasks with a planning: a sub-task's comes from its parent, read if not listed. */
const plannedApi = {
    ...projectsApi,
    projectsIdTasksGet: async () => ({
        data: {
            list: [
                {
                    assignee: null,
                    completed_at: null,
                    id: 't6',
                    labels: [],
                    milestone: 'm1',
                    name: 'Launch',
                    number: 6,
                    sprint: 2,
                    status: 's1',
                },
                {
                    assignee: null,
                    completed_at: null,
                    id: 't7',
                    labels: [],
                    milestone: null,
                    name: 'Call the client',
                    number: 7,
                    parent_task: 'p9',
                    sprint: null,
                    status: 's1',
                },
            ],
        },
        headers: { 'content-range': 'items 0-1/2' },
    }),
    projectsIdTasksTaskIdGet: async () => ({
        data: { id: 'p9', milestone: 'm1', number: 9, sprint: 3 },
    }),
} as unknown as ProjectsApi;

/**
 * The "milestone and sprint" column: a task's own, and a sub-task's from
 * its parent (it has none of its own), said so.
 */
export const SubtasksFollowTheirParent: Story = {
    play: async ({ canvasElement }) => {
        await waitFor(() => {
            const plans = [
                ...canvasElement.querySelectorAll(
                    '[data-slot="rich-text-editor-widget-task-planning"]',
                ),
            ];
            expect(plans.map((p) => p.firstChild?.textContent)).toEqual([
                'Beta · Sprint 2',
                'Beta · Sprint 3',
            ]);
            expect(plans[1]).toHaveAttribute(
                'title',
                'From its parent task #9',
            );
        });
    },
    render: (args) => (
        <APIContext.Provider
            value={{ ...apiDefault, projects: plannedApi, ready: true }}
        >
            <Harness
                {...args}
                initialValue={widgetDoc('project.taskList', {
                    columns: ['milestone'],
                })}
            />
        </APIContext.Provider>
    ),
};
