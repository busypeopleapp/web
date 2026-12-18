import { useState } from 'react';

import {
    type IChecklistSubTask,
    SubTaskChecklist,
} from '@busypeople/ui/components/sub-task-checklist';
import WorkspaceContext from '@busypeople/ui/hooks/workspace/context';
import { cn } from '@busypeople/ui/lib/utils';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

const SUBS: IChecklistSubTask[] = [
    {
        completed_at: '2026-12-01',
        id: 's1',
        name: 'Write the notes',
        number: 121,
    },
    { id: 's2', name: 'Tag the build', number: 122 },
    { id: 's3', name: 'Announce it', number: 124 },
];

/** The checklist over its own subtasks: ticking and adding change them. */
const Harness = ({
    initial = SUBS,
    onAdd,
    onToggle,
}: {
    initial?: IChecklistSubTask[];
    onAdd: (name: string) => Promise<void>;
    onToggle: (task: IChecklistSubTask, done: boolean) => Promise<void>;
}) => {
    const [subs, setSubs] = useState(initial);
    return (
        <SubTaskChecklist
            className={cn('w-72')}
            renderName={(t) => <a href={`#task-${t.number}`}>{t.name}</a>}
            subTasks={subs}
            onAdd={async (name) => {
                await onAdd(name);
                setSubs((s) => [
                    ...s,
                    { id: `n${s.length}`, name, number: 130 + s.length },
                ]);
            }}
            onToggle={async (task, done) => {
                await onToggle(task, done);
                setSubs((s) =>
                    s.map((t) =>
                        t.id === task.id
                            ? {
                                  ...t,
                                  closed: false,
                                  completed_at: done ? '2026-12-03' : null,
                              }
                            : t,
                    ),
                );
            }}
        />
    );
};

const meta: Meta<typeof Harness> = {
    args: { onAdd: fn(async () => {}), onToggle: fn(async () => {}) },
    component: Harness,
    title: 'UI/SubTaskChecklist',
};

export default meta;
type Story = StoryObj<typeof Harness>;

/** The open subtasks first; a done one ticked and struck through. */
export const OpenFirst: Story = {
    play: async ({ canvas }) => {
        const items = canvas.getAllByRole('listitem');
        await expect(items.map((i) => i.textContent)).toEqual([
            'Tag the build#122',
            'Announce it#124',
            'Write the notes#121',
        ]);
        await expect(
            canvas.getByRole('checkbox', { name: 'Reopen #121' }),
        ).toBeChecked();
        await expect(
            canvas.getByRole('link', { name: 'Tag the build' }),
        ).toHaveAttribute('href', '#task-122');
    },
};

/** Ticking a subtask completes it, in place. */
export const Tick: Story = {
    play: async ({ args, canvas }) => {
        await userEvent.click(
            canvas.getByRole('checkbox', { name: 'Complete #122' }),
        );
        await waitFor(() =>
            expect(args.onToggle).toHaveBeenCalledWith(
                expect.objectContaining({ id: 's2' }),
                true,
            ),
        );
        await expect(
            await canvas.findByRole('checkbox', { name: 'Reopen #122' }),
        ).toBeChecked();
    },
};

/** A closed subtask: done, marked Closed; unticking it reopens it. */
export const Closed: Story = {
    args: {
        initial: [
            { id: 's2', name: 'Tag the build', number: 122 },
            {
                closed: true,
                completed_at: '2026-12-02',
                id: 's4',
                name: 'Old idea',
                number: 125,
            },
        ],
    },
    play: async ({ args, canvas }) => {
        const items = canvas.getAllByRole('listitem');
        await expect(items[1]).toHaveTextContent('Old ideaClosed#125');
        await userEvent.click(
            canvas.getByRole('checkbox', { name: 'Reopen #125' }),
        );
        await waitFor(() =>
            expect(args.onToggle).toHaveBeenCalledWith(
                expect.objectContaining({ closed: true, id: 's4' }),
                false,
            ),
        );
        await expect(
            await canvas.findByRole('checkbox', { name: 'Complete #125' }),
        ).not.toBeChecked();
    },
};

/** "Add a subtask" adds it at the end of the list. */
export const Add: Story = {
    play: async ({ args, canvas }) => {
        await userEvent.click(
            canvas.getByRole('button', { name: 'Add a subtask' }),
        );
        await userEvent.type(
            canvas.getByRole('textbox', { name: 'Subtask name' }),
            'Thank the team{Enter}',
        );
        await waitFor(() =>
            expect(args.onAdd).toHaveBeenCalledWith('Thank the team'),
        );
        await expect(
            await canvas.findByRole('link', { name: 'Thank the team' }),
        ).toBeVisible();
    },
};

/** A read-only workspace: the boxes are off, nothing to add. */
export const InReadOnlyWorkspace: Story = {
    decorators: [
        (Story) => (
            <WorkspaceContext.Provider
                value={{ ready: true, state: 'read_only' }}
            >
                <Story />
            </WorkspaceContext.Provider>
        ),
    ],
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('checkbox', { name: 'Complete #122' }),
        ).toBeDisabled();
        await expect(
            canvas.getByRole('checkbox', { name: 'Reopen #121' }),
        ).toBeDisabled();
        await expect(
            canvas.queryByRole('button', { name: 'Add a subtask' }),
        ).toBeNull();
        // Still opened from here.
        await expect(
            canvas.getByRole('link', { name: 'Tag the build' }),
        ).toBeVisible();
    },
};

/** Loading, then a failure: said in place. */
export const Failed: Story = {
    play: async ({ canvasElement }) => {
        await expect(
            within(canvasElement).getByText('Failed to load subtasks.'),
        ).toBeVisible();
    },
    render: () => <SubTaskChecklist error subTasks={undefined} />,
};

/** Under a title of its own (the task panel): not titled twice. */
export const HiddenTitle: Story = {
    play: async ({ canvas }) => {
        await expect(canvas.queryByText('Subtasks')).not.toBeInTheDocument();
        await expect(canvas.getAllByRole('listitem')).toHaveLength(3);
    },
    render: () => <SubTaskChecklist hideTitle subTasks={SUBS} />,
};
