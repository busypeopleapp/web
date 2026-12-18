import { useState } from 'react';

import {
    SubTaskFoldButton,
    SubTaskGroup,
    SubTaskProgress,
    SubTaskQuickAdd,
    SubTaskRail,
} from '@busypeople/ui/components/sub-tasks';
import WorkspaceContext from '@busypeople/ui/hooks/workspace/context';
import { cn } from '@busypeople/ui/lib/utils';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

interface ISub {
    archived_at?: null | string;
    completed_at?: null | string;
    id: string;
    name: string;
    number: number;
}

const SUBS: ISub[] = [
    {
        completed_at: '2026-12-01',
        id: 's1',
        name: 'Write the notes',
        number: 121,
    },
    { id: 's2', name: 'Tag the build', number: 122 },
    {
        completed_at: '2026-12-02',
        id: 's3',
        name: 'Book the room',
        number: 123,
    },
    { id: 's4', name: 'Announce it', number: 124 },
];

/** A parent row, folded at first, and its subtasks under it. */
const Harness = ({
    hidden,
    onAdd,
}: {
    /** A filter left these out: "2 other subtasks don't match". */
    hidden?: { count: number; onShow: () => void };
    onAdd?: (name: string) => Promise<void>;
}) => {
    const [open, setOpen] = useState(false);
    const [doneShown, setDoneShown] = useState(false);
    const [subs, setSubs] = useState(SUBS);
    return (
        <table className={cn('text-sm', 'w-120')}>
            <tbody>
                <tr className={cn('border-b', 'h-11')}>
                    <td className={cn('pl-3', 'w-12')}>
                        <SubTaskFoldButton
                            number={120}
                            open={open}
                            onToggle={() => setOpen((o) => !o)}
                        />
                    </td>
                    <td className={cn('px-3')}>#120 Ship the release</td>
                    <td className={cn('px-3')}>
                        <SubTaskProgress done={2} total={4} />
                    </td>
                </tr>
                {open && (
                    <SubTaskGroup
                        columnCount={3}
                        doneShown={doneShown}
                        hidden={hidden}
                        railClassName={cn('left-5')}
                        renderRow={(t, last) => (
                            <tr className={cn('border-b', 'h-9')}>
                                <td className={cn('relative')}>
                                    <SubTaskRail
                                        className={cn('left-5')}
                                        end={last}
                                    />
                                </td>
                                <td className={cn('px-3')} colSpan={2}>
                                    #{t.number} {t.name}
                                </td>
                            </tr>
                        )}
                        subTasks={subs}
                        onAdd={
                            onAdd &&
                            (async (name) => {
                                await onAdd(name);
                                setSubs((s) => [
                                    ...s,
                                    {
                                        id: `n${s.length}`,
                                        name,
                                        number: 200 + s.length,
                                    },
                                ]);
                            })
                        }
                        onDoneShownChange={setDoneShown}
                    />
                )}
            </tbody>
        </table>
    );
};

const meta: Meta<typeof Harness> = {
    component: Harness,
    title: 'UI/SubTasks',
};

export default meta;
type Story = StoryObj<typeof Harness>;

/**
 * The chevron unfolds the subtasks: the open ones first, the done ones
 * folded into "2 done" until it is clicked.
 */
export const Unfolding: Story = {
    args: { onAdd: fn(async () => {}) },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const unfold = canvas.getByRole('button', {
            name: 'Unfold the subtasks of #120',
        });
        await expect(unfold).toHaveAttribute('aria-expanded', 'false');
        await expect(canvas.queryByText(/Tag the build/)).toBeNull();

        await userEvent.click(unfold);
        await expect(
            canvas.getByRole('button', { name: 'Fold the subtasks of #120' }),
        ).toHaveAttribute('aria-expanded', 'true');
        const rows = canvas.getAllByRole('row').map((r) => r.textContent);
        // The open ones first, in their order, then "2 done".
        await expect(rows.slice(1, 4)).toEqual([
            '#122 Tag the build',
            '#124 Announce it',
            '2 done',
        ]);
        await expect(canvas.queryByText(/Write the notes/)).toBeNull();

        await userEvent.click(canvas.getByRole('button', { name: '2 done' }));
        await expect(canvas.getByText(/Write the notes/)).toBeVisible();
        await expect(canvas.getByText(/Book the room/)).toBeVisible();

        await userEvent.click(
            canvas.getByRole('button', { name: 'Fold the subtasks of #120' }),
        );
        await expect(canvas.queryByText(/Tag the build/)).toBeNull();
    },
};

/** The progress ring says how many subtasks are done. */
export const Progress: Story = {
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('img', { name: '2 of 4 subtasks done' }),
        ).toHaveTextContent('2/4');
    },
};

/** Without the done count, the ring stays empty: the total alone. */
export const ProgressTotalOnly: Story = {
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('img', { name: '3 subtasks' }),
        ).toHaveTextContent('3');
    },
    render: () => <SubTaskProgress total={3} />,
};

/** A read-only workspace: the subtasks unfold, but none can be added. */
export const InReadOnlyWorkspace: Story = {
    args: { onAdd: fn(async () => {}) },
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
        await userEvent.click(
            canvas.getByRole('button', { name: 'Unfold the subtasks of #120' }),
        );
        await expect(canvas.getByText(/Tag the build/)).toBeVisible();
        await expect(
            canvas.queryByRole('button', { name: 'Add a subtask' }),
        ).toBeNull();
    },
};

/**
 * Quick add: a name, Enter, and the field is empty and focused for the
 * next one. Enter on an empty name puts the button back.
 */
export const QuickAdd: Story = {
    args: { onAdd: fn(async () => {}) },
    play: async ({ args, canvas }) => {
        await userEvent.click(
            canvas.getByRole('button', { name: 'Unfold the subtasks of #120' }),
        );
        await userEvent.click(
            canvas.getByRole('button', { name: 'Add a subtask' }),
        );
        const field = canvas.getByRole('textbox', { name: 'Subtask name' });
        await expect(field).toHaveFocus();

        await userEvent.type(field, 'Write the changelog{Enter}');
        await waitFor(() =>
            expect(args.onAdd).toHaveBeenCalledWith('Write the changelog'),
        );
        await expect(
            await canvas.findByText(/Write the changelog/),
        ).toBeVisible();
        await waitFor(() =>
            expect(
                canvas.getByRole('textbox', { name: 'Subtask name' }),
            ).toHaveValue(''),
        );
        await expect(
            canvas.getByRole('textbox', { name: 'Subtask name' }),
        ).toHaveFocus();

        await userEvent.keyboard('{Enter}');
        await expect(
            canvas.getByRole('button', { name: 'Add a subtask' }),
        ).toBeVisible();
        await expect(args.onAdd).toHaveBeenCalledTimes(1);
    },
};

/** A failed add is said under the field, the name kept. */
export const QuickAddFails: Story = {
    play: async ({ canvas }) => {
        await userEvent.click(
            canvas.getByRole('button', { name: 'Add a subtask' }),
        );
        const field = canvas.getByRole('textbox', { name: 'Subtask name' });
        await userEvent.type(field, 'Oops{Enter}');
        await expect(
            await canvas.findByText('Failed to create subtask.'),
        ).toBeVisible();
        await expect(field).toHaveValue('Oops');
    },
    render: () => (
        <SubTaskQuickAdd
            onAdd={() => Promise.reject(new Error('network down'))}
        />
    ),
};

/** Escape puts the button back, without adding. */
export const QuickAddEscape: Story = {
    args: { onAdd: fn(async () => {}) },
    play: async ({ canvas }) => {
        await userEvent.click(
            canvas.getByRole('button', { name: 'Add a subtask' }),
        );
        await userEvent.type(
            canvas.getByRole('textbox', { name: 'Subtask name' }),
            'Never mind{Escape}',
        );
        await expect(
            canvas.getByRole('button', { name: 'Add a subtask' }),
        ).toBeVisible();
    },
    render: (args) => <SubTaskQuickAdd onAdd={args.onAdd!} />,
};

/** Filtered: the subtasks left out are counted, a click shows them. */
export const HiddenByAFilter: Story = {
    args: { hidden: { count: 2, onShow: fn() } },
    play: async ({ args, canvasElement }) => {
        const canvas = within(canvasElement);
        await userEvent.click(
            canvas.getByRole('button', { name: 'Unfold the subtasks of #120' }),
        );
        const show = canvas.getByRole('button', {
            name: '2 other subtasks don’t match: show them',
        });
        // Last of the group: the rail ends on it.
        const rows = canvas.getAllByRole('row');
        await expect(rows.at(-1)).toContainElement(show);
        await userEvent.click(show);
        await expect(args.hidden!.onShow).toHaveBeenCalled();
    },
};
