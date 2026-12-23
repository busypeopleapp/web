import { type ComponentType, useState } from 'react';

import type {
    DocumentsResolvedTask,
    ProjectsApi,
} from '@busypeople/server/client/api';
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

/** The tasks the server knows, as resolved. */
const TASKS: Record<string, DocumentsResolvedTask> = {
    t1: { completed: true, name: 'Write the specs', number: 12 },
    t2: { name: 'Tag the build', number: 122, project: 'p1' },
    t3: {
        completed: true,
        name: 'Plans and prices per environment, on every store',
        number: 48,
        project: 'p1',
    },
    t4: {
        name: 'Plans and prices per environment, on every store',
        number: 49,
        project: 'p1',
    },
};

const projectsMyGet = fn(async () => ({
    data: { list: [{ id: 'p1', name: 'Website' }] },
}));
const projectsIdTasksPost = fn(async () => ({ data: { id: 'new-task' } }));
const projectsIdTasksTaskIdDelete = fn(async () => ({ data: undefined }));
/** A task found by its number: #122 only. */
const projectsTasksByNumberNumberGet = fn(async (_w: string, n: number) => {
    if (n !== 122) throw new Error('not found');
    return {
        data: { id: 't2', name: 'Tag the build', number: 122, project: 'p1' },
    };
});

const withServices = (Story: ComponentType) => {
    projectsIdTasksPost.mockClear();
    projectsIdTasksTaskIdDelete.mockClear();
    projectsTasksByNumberNumberGet.mockClear();
    return (
        <APIContext.Provider
            value={{
                ...apiDefault,
                projects: {
                    projectsIdTasksPost,
                    projectsIdTasksTaskIdDelete,
                    projectsMyGet,
                    projectsTasksByNumberNumberGet,
                } as unknown as ProjectsApi,
                ready: true,
            }}
        >
            <WorkspaceContext.Provider
                value={{ ready: true, workspace: { id: 'w1' } as Workspace }}
            >
                <ReferencesContext.Provider
                    value={{
                        ...referencesDefault,
                        active: true,
                        get: ((kind: string, id: string) =>
                            kind === 'task'
                                ? TASKS[id]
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
    title: 'UI/RichTextEditor/To-dos',
};

export default meta;
type Story = StoryObj<typeof RichTextEditor>;

/** A to-do list of one item, linked to a task or not. */
const todos = (
    task: null | string,
    checked = false,
    text = 'Write the specs',
): RichTextEditorValue => ({
    content: [
        {
            content: [
                {
                    attrs: { checked, task },
                    content: [
                        {
                            content: [{ text, type: 'text' }],
                            type: 'paragraph',
                        },
                    ],
                    type: 'taskItem',
                },
            ],
            type: 'taskList',
        },
    ],
    type: 'doc',
});

const Harness = ({
    initialValue,
    onChange,
    ...rest
}: Omit<IRichTextEditorProps, 'onChange' | 'value'> & {
    initialValue: RichTextEditorValue;
    onChange?: IRichTextEditorProps['onChange'];
}) => {
    const [value, setValue] = useState<RichTextEditorValue | null>(
        initialValue,
    );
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

const lastDoc = (onChange: IRichTextEditorProps['onChange']) =>
    (onChange as ReturnType<typeof fn>).mock.calls.at(-1)?.[0] as
        RichTextEditorValue | undefined;

/**
 * Linked to a done task: ticked from the task (whatever was saved), can't
 * be ticked here, the task shown after it.
 */
export const LinkedFollowsItsTask: Story = {
    play: async ({ canvas, canvasElement }) => {
        const box = await canvas.findByRole('checkbox', {
            name: 'Done when its task is done',
        });
        await expect(box).toBeChecked();
        await expect(box).toBeDisabled();
        await expect(
            canvasElement.querySelector(
                '[data-slot="rich-text-editor-todo-task"]',
            ),
        ).toHaveTextContent('#12 Write the specs');
        await expect(
            canvas.queryByRole('button', { name: 'Make it a task' }),
        ).toBeNull();
    },
    render: (args) => <Harness {...args} initialValue={todos('t1')} />,
};

/**
 * Made a task: named from its text, in the project given, then linked to
 * it in the document.
 */
export const MakeItATask: Story = {
    args: { taskDefaults: { project: 'p1' } },
    play: async ({ args, canvas, canvasElement }) => {
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Make it a task' }),
        );
        const dialog = await waitFor(() => {
            const found = canvasElement.ownerDocument.querySelector(
                '[data-slot="rich-text-editor-task-dialog"]',
            ) as HTMLElement | null;
            expect(found).not.toBeNull();
            return within(found!);
        });
        await waitFor(() =>
            expect(dialog.getByLabelText('Task')).toHaveValue(
                'Write the specs',
            ),
        );
        await userEvent.click(
            dialog.getByRole('button', { name: 'Create the task' }),
        );

        await waitFor(() =>
            expect(projectsIdTasksPost).toHaveBeenCalledWith('w1', 'p1', {
                name: 'Write the specs',
            }),
        );
        await waitFor(() => {
            const item = lastDoc(args.onChange)?.content?.[0]?.content?.[0];
            expect(item?.attrs).toMatchObject({ task: 'new-task' });
        });
    },
    render: (args) => <Harness {...args} initialValue={todos(null)} />,
};

/** Not linked: ticked by hand. */
export const UnlinkedTicksByHand: Story = {
    play: async ({ args, canvas }) => {
        const box = await canvas.findByRole('checkbox', { name: 'Done' });
        await expect(box).toBeEnabled();
        await userEvent.click(box);
        await waitFor(() => {
            const item = lastDoc(args.onChange)?.content?.[0]?.content?.[0];
            expect(item?.attrs).toMatchObject({ checked: true, task: null });
        });
    },
    render: (args) => <Harness {...args} initialValue={todos(null)} />,
};

/** Read-only, then edited (a description clicked): the button comes. */
const EditLater = (args: IRichTextEditorProps) => {
    const [readOnly, setReadOnly] = useState(true);
    return (
        <div className={cn('flex', 'flex-col', 'gap-2')}>
            <button type="button" onClick={() => setReadOnly(false)}>
                Edit
            </button>
            <Harness {...args} initialValue={todos(null)} readOnly={readOnly} />
        </div>
    );
};

/**
 * Shown read-only first, as a description is: no button; once editing,
 * "Make it a task" is there.
 */
export const ButtonOnceEditing: Story = {
    play: async ({ canvas }) => {
        await canvas.findByRole('checkbox', { name: 'Done' });
        await expect(
            canvas.queryByRole('button', { name: 'Make it a task' }),
        ).toBeNull();
        await userEvent.click(canvas.getByRole('button', { name: 'Edit' }));
        await canvas.findByRole('button', { name: 'Make it a task' });
        await expect(
            canvas.getByRole('checkbox', { name: 'Done' }),
        ).toBeEnabled();
    },
    render: (args) => <EditLater {...args} />,
};

/** The button sits right after the to-do's text, not at the line's end. */
export const ButtonNextToText: Story = {
    play: async ({ canvas, canvasElement }) => {
        const button = await canvas.findByRole('button', {
            name: 'Make it a task',
        });
        const text = canvasElement
            .querySelector('[data-type="taskItem"] p')!
            .getBoundingClientRect();
        const gap = button.getBoundingClientRect().left - text.right;
        await expect(gap).toBeGreaterThanOrEqual(0);
        await expect(gap).toBeLessThan(24);
    },
    render: (args) => <Harness {...args} initialValue={todos(null)} />,
};

/**
 * In a task's description: a subtask of that task, in its project (none
 * to pick).
 */
export const MakeItASubtask: Story = {
    args: {
        onTaskCreated: fn(),
        taskDefaults: { parent: 't9', project: 'p1' },
    },
    play: async ({ args, canvas, canvasElement }) => {
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Make it a subtask' }),
        );
        const dialog = await waitFor(() => {
            const found = canvasElement.ownerDocument.querySelector(
                '[data-slot="rich-text-editor-task-dialog"]',
            ) as HTMLElement | null;
            expect(found).not.toBeNull();
            return within(found!);
        });
        await expect(dialog.queryByText('Project')).toBeNull();
        await waitFor(() =>
            expect(dialog.getByLabelText('Task')).toHaveValue(
                'Write the specs',
            ),
        );
        await userEvent.click(
            dialog.getByRole('button', { name: 'Create the task' }),
        );
        await waitFor(() =>
            expect(projectsIdTasksPost).toHaveBeenCalledWith('w1', 'p1', {
                name: 'Write the specs',
                parent_task: 't9',
            }),
        );
        // The page hears of it: its subtasks, read again.
        await waitFor(() =>
            expect(args.onTaskCreated).toHaveBeenCalledWith('new-task'),
        );
    },
    render: (args) => <Harness {...args} initialValue={todos(null)} />,
};

/** In a milestone's description: a task of that milestone. */
export const MakeItAMilestoneTask: Story = {
    args: { taskDefaults: { milestone: 'm1', project: 'p1' } },
    play: async ({ canvas, canvasElement }) => {
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Make it a task' }),
        );
        const dialog = await waitFor(() => {
            const found = canvasElement.ownerDocument.querySelector(
                '[data-slot="rich-text-editor-task-dialog"]',
            ) as HTMLElement | null;
            expect(found).not.toBeNull();
            return within(found!);
        });
        await waitFor(() =>
            expect(dialog.getByLabelText('Task')).toHaveValue(
                'Write the specs',
            ),
        );
        await userEvent.click(
            dialog.getByRole('button', { name: 'Create the task' }),
        );
        await waitFor(() =>
            expect(projectsIdTasksPost).toHaveBeenCalledWith('w1', 'p1', {
                milestone: 'm1',
                name: 'Write the specs',
            }),
        );
    },
    render: (args) => <Harness {...args} initialValue={todos(null)} />,
};

/**
 * In a subtask's description: no tasks from to-dos (subtasks have none),
 * but linking one that exists is fine.
 */
export const NoTaskInASubtask: Story = {
    args: { taskDefaults: false },
    play: async ({ canvas }) => {
        await canvas.findByRole('checkbox', { name: 'Done' });
        await expect(
            canvas.queryByRole('button', { name: /^Make it a/ }),
        ).toBeNull();
        await expect(
            canvas.getByRole('button', { name: 'Link to a task' }),
        ).toBeInTheDocument();
    },
    render: (args) => <Harness {...args} initialValue={todos(null)} />,
};

/** The confirmation a linked to-do's "Delete subtask" opens. */
const removeDialog = async (canvasElement: HTMLElement) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(
        await within(canvasElement).findByRole('button', {
            name: 'Delete subtask',
        }),
    );
    const dialog = await body.findByRole('alertdialog');
    // It fades in.
    await waitFor(() =>
        expect(within(dialog).getByText('Delete subtask #122?')).toBeVisible(),
    );
    await expect(
        within(dialog).getByText(
            'Its comments and history go with it. The to-do stays here, as a plain to-do.',
        ),
    ).toBeVisible();
    return within(dialog);
};

/**
 * In a task's description, a linked to-do: "Unlink only" keeps the
 * subtask, and the to-do stays a plain to-do.
 */
export const UnlinkOnly: Story = {
    args: { taskDefaults: { parent: 't9', project: 'p1' } },
    play: async ({ args, canvasElement }) => {
        const dialog = await removeDialog(canvasElement);
        await userEvent.click(
            dialog.getByRole('button', { name: 'Unlink only' }),
        );
        await waitFor(() => {
            const item = lastDoc(args.onChange)?.content?.[0]?.content?.[0];
            expect(item?.attrs).toMatchObject({ checked: false, task: null });
        });
        await expect(projectsIdTasksTaskIdDelete).not.toHaveBeenCalled();
        await expect(
            await within(canvasElement).findByRole('checkbox', {
                name: 'Done',
            }),
        ).toBeEnabled();
    },
    render: (args) => <Harness {...args} initialValue={todos('t2')} />,
};

/** "Delete subtask" deletes it, then unlinks the to-do. */
export const DeleteSubtask: Story = {
    args: { taskDefaults: { parent: 't9', project: 'p1' } },
    play: async ({ args, canvasElement }) => {
        const dialog = await removeDialog(canvasElement);
        await userEvent.click(
            dialog.getByRole('button', { name: 'Delete subtask' }),
        );
        await waitFor(() =>
            expect(projectsIdTasksTaskIdDelete).toHaveBeenCalledWith(
                'w1',
                'p1',
                't2',
            ),
        );
        await waitFor(() => {
            const item = lastDoc(args.onChange)?.content?.[0]?.content?.[0];
            expect(item?.attrs).toMatchObject({ task: null });
        });
    },
    render: (args) => <Harness {...args} initialValue={todos('t2')} />,
};

/** A failed delete says so, and keeps the link. */
export const DeleteSubtaskFails: Story = {
    args: { taskDefaults: { parent: 't9', project: 'p1' } },
    play: async ({ args, canvasElement }) => {
        projectsIdTasksTaskIdDelete.mockRejectedValueOnce(
            new Error('network down'),
        );
        const dialog = await removeDialog(canvasElement);
        await userEvent.click(
            dialog.getByRole('button', { name: 'Delete subtask' }),
        );
        await expect(
            await dialog.findByText('The subtask could not be deleted.'),
        ).toBeVisible();
        await expect(
            (args.onChange as ReturnType<typeof fn>).mock.calls,
        ).toHaveLength(0);
    },
    render: (args) => <Harness {...args} initialValue={todos('t2')} />,
};

/** In a page, the same choice reads "Delete task". */
export const DeleteTaskInAPage: Story = {
    args: { taskDefaults: { project: 'p1' } },
    play: async ({ canvasElement }) => {
        await userEvent.click(
            await within(canvasElement).findByRole('button', {
                name: 'Delete task',
            }),
        );
        const dialog = within(
            await within(canvasElement.ownerDocument.body).findByRole(
                'alertdialog',
            ),
        );
        await waitFor(() =>
            expect(dialog.getByText('Delete task #122?')).toBeVisible(),
        );
        await expect(
            dialog.getByRole('button', { name: 'Delete task' }),
        ).toBeVisible();
    },
    render: (args) => <Harness {...args} initialValue={todos('t2')} />,
};

/** The dialog "Link to a task" opens. */
const linkDialog = async (canvasElement: HTMLElement) =>
    waitFor(() => {
        const found = canvasElement.ownerDocument.querySelector(
            '[data-slot="rich-text-editor-todo-link-dialog"]',
        ) as HTMLElement | null;
        expect(found).not.toBeNull();
        return within(found!);
    });

/**
 * Linked to a task that exists, found by its number: the to-do then
 * follows it, its task shown after it.
 */
export const LinkAnExistingTask: Story = {
    play: async ({ args, canvas, canvasElement }) => {
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Link to a task' }),
        );
        const dialog = await linkDialog(canvasElement);
        // Nothing picked yet: refused.
        await userEvent.click(dialog.getByRole('button', { name: 'Link' }));
        await expect(projectsTasksByNumberNumberGet).not.toHaveBeenCalled();
        await userEvent.type(dialog.getByLabelText('Task'), '#122');
        await userEvent.click(
            await dialog.findByRole('option', { name: /Tag the build/ }),
        );
        await userEvent.click(dialog.getByRole('button', { name: 'Link' }));

        await waitFor(() => {
            const item = lastDoc(args.onChange)?.content?.[0]?.content?.[0];
            expect(item?.attrs).toMatchObject({ task: 't2' });
        });
        await waitFor(() =>
            expect(
                canvasElement.querySelector(
                    '[data-slot="rich-text-editor-todo-task"]',
                ),
            ).toHaveTextContent('#122 Tag the build'),
        );
    },
    render: (args) => <Harness {...args} initialValue={todos(null)} />,
};

/** In a task's description: that task isn't offered. */
export const LinkNotToItself: Story = {
    args: { taskDefaults: { parent: 't2', project: 'p1' } },
    play: async ({ canvas, canvasElement }) => {
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Link to a task' }),
        );
        const dialog = await linkDialog(canvasElement);
        await userEvent.type(dialog.getByLabelText('Task'), '#122');
        await waitFor(() =>
            expect(projectsTasksByNumberNumberGet).toHaveBeenCalled(),
        );
        await new Promise((r) => setTimeout(r, 100));
        await expect(dialog.queryByRole('option')).toBeNull();
    },
    render: (args) => <Harness {...args} initialValue={todos(null)} />,
};

const LONG_TEXT =
    'The plans and their prices are set for each environment, then checked in the store';

/**
 * A long linked to-do in a narrow place: its text takes the whole width
 * after the box, its task below, cut to fit.
 */
const expectTaskBelowText = async (canvasElement: HTMLElement) => {
    const chip = await waitFor(() => {
        const found = canvasElement.querySelector(
            '[data-slot="rich-text-editor-todo-task"]',
        );
        expect(found).toHaveTextContent('Plans and prices');
        return found!;
    });
    const item = chip.closest('[data-type="taskItem"]')!;
    const itemBox = item.getBoundingClientRect();
    const box = item.querySelector('input')!.getBoundingClientRect();
    const text = item.querySelector('p')!.getBoundingClientRect();
    const task = chip.getBoundingClientRect();
    await expect(text.width).toBeGreaterThan(itemBox.width - 40);
    // The box stays on the first line, before the text.
    await expect(box.right).toBeLessThanOrEqual(text.left);
    await expect(box.bottom).toBeLessThan(text.top + 28);
    await expect(task.top).toBeGreaterThanOrEqual(text.bottom - 1);
    await expect(Math.abs(task.left - text.left)).toBeLessThan(2);
    for (const el of [chip, ...chip.querySelectorAll('*')])
        await expect(el.getBoundingClientRect().right).toBeLessThanOrEqual(
            itemBox.right + 1,
        );
    await expect(item.scrollWidth).toBeLessThanOrEqual(item.clientWidth);
};

/** On a phone, while editing. */
export const LinkedOnAPhone: Story = {
    play: async ({ canvasElement }) => expectTaskBelowText(canvasElement),
    render: (args) => (
        <div className={cn('w-80')}>
            <Harness {...args} initialValue={todos('t4', false, LONG_TEXT)} />
        </div>
    ),
};

/** On a phone, read-only, done. */
export const LinkedOnAPhoneReadOnly: Story = {
    play: async ({ canvasElement }) => expectTaskBelowText(canvasElement),
    render: (args) => (
        <div className={cn('w-80')}>
            <Harness
                {...args}
                initialValue={todos('t3', true, LONG_TEXT)}
                readOnly
            />
        </div>
    ),
};

/** A narrow column of a wide editor. */
export const LinkedInANarrowColumn: Story = {
    play: async ({ canvasElement }) => expectTaskBelowText(canvasElement),
    render: (args) => (
        <Harness
            {...args}
            initialValue={{
                content: [
                    {
                        content: [0, 1, 2].map((i) => ({
                            content:
                                i === 0
                                    ? todos('t4', false, LONG_TEXT).content
                                    : [{ type: 'paragraph' }],
                            type: 'column',
                        })),
                        type: 'columns',
                    },
                ],
                type: 'doc',
            }}
        />
    ),
};

/** Where both fit, the task stays right after the text, on its line. */
export const LinkedTaskNextToText: Story = {
    play: async ({ canvasElement }) => {
        const chip = await waitFor(() => {
            const found = canvasElement.querySelector(
                '[data-slot="rich-text-editor-todo-task"]',
            );
            expect(found).toHaveTextContent('#122 Tag the build');
            return found!.getBoundingClientRect();
        });
        const text = canvasElement
            .querySelector('[data-type="taskItem"] p')!
            .getBoundingClientRect();
        await expect(chip.left - text.right).toBeGreaterThanOrEqual(0);
        await expect(chip.left - text.right).toBeLessThan(24);
        await expect(chip.top).toBeLessThan(text.bottom);
    },
    render: (args) => <Harness {...args} initialValue={todos('t2')} />,
};
