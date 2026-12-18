import { useState } from 'react';

import { Button } from '@busypeople/ui/components/button';
import {
    type IParentCandidate,
    MoveUnderDialog,
} from '@busypeople/ui/components/move-under-dialog';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, screen, userEvent, waitFor } from 'storybook/test';

const TASKS: IParentCandidate[] = [
    { id: 't120', name: 'Ship release 0.4', number: 120 },
    { id: 't140', name: 'Migrate the database', number: 140 },
];

/** A button opening the dialog, as the task page does. */
const Harness = ({
    leaves,
    onMove,
    search,
}: {
    leaves?: { milestone?: string; sprint?: number };
    onMove: (parent: IParentCandidate) => Promise<boolean>;
    search: (query: string) => Promise<IParentCandidate[]>;
}) => {
    const [open, setOpen] = useState(false);
    return (
        <>
            <Button onClick={() => setOpen(true)}>{'Move'}</Button>
            <MoveUnderDialog
                leaves={leaves}
                open={open}
                search={search}
                task={{ name: 'Announce it on the blog', number: 124 }}
                onMove={onMove}
                onOpenChange={setOpen}
            />
        </>
    );
};

const meta: Meta<typeof Harness> = {
    args: {
        onMove: fn(async () => true),
        search: fn(async (query: string) =>
            TASKS.filter(
                (t) =>
                    !query ||
                    t.name.toLowerCase().includes(query.toLowerCase()) ||
                    `#${t.number}`.includes(query),
            ),
        ),
    },
    component: Harness,
    title: 'UI/MoveUnderDialog',
};

export default meta;
type Story = StoryObj<typeof Harness>;

const openDialog = async (canvas: { getByRole: typeof screen.getByRole }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Move' }));
    const dialog = await screen.findByRole('dialog');
    await waitFor(() => expect(dialog).toBeVisible());
    return dialog;
};

/** The latest tasks listed at once; a search narrows them; a pick moves. */
export const PickAndMove: Story = {
    play: async ({ args, canvas }) => {
        const dialog = await openDialog(canvas);
        await expect(dialog).toHaveTextContent('Move #124 under a task');
        await waitFor(() =>
            expect(screen.getAllByRole('option')).toHaveLength(2),
        );
        await expect(
            screen.getByRole('button', { name: 'Move' }),
        ).toBeDisabled();
        await userEvent.type(
            screen.getByRole('textbox', { name: 'Task number or name…' }),
            'migrate',
        );
        await waitFor(() =>
            expect(screen.getAllByRole('option')).toHaveLength(1),
        );
        await userEvent.click(
            screen.getByRole('option', { name: /Migrate the database/ }),
        );
        await userEvent.click(
            screen.getByRole('button', { name: 'Move under #140' }),
        );
        await expect(args.onMove).toHaveBeenCalledWith(TASKS[1]);
        await waitFor(() =>
            expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
        );
    },
};

/** In a milestone and a sprint: both named before moving. */
export const LeavesMilestoneAndSprint: Story = {
    args: { leaves: { milestone: 'Beta', sprint: 12 } },
    play: async ({ canvas }) => {
        const dialog = await openDialog(canvas);
        await expect(dialog).toHaveTextContent(
            '#124 will leave the milestone Beta and sprint 12: subtasks have neither.',
        );
    },
};

/** In a sprint only. */
export const LeavesSprint: Story = {
    args: { leaves: { sprint: 12 } },
    play: async ({ canvas }) => {
        const dialog = await openDialog(canvas);
        await expect(dialog).toHaveTextContent(
            '#124 will leave sprint 12: subtasks have none.',
        );
    },
};

/** Refused by the server: the dialog stays, to pick another. */
export const Refused: Story = {
    args: { onMove: fn(async () => false) },
    play: async ({ args, canvas }) => {
        await openDialog(canvas);
        await userEvent.click(
            await screen.findByRole('option', { name: /Ship release 0.4/ }),
        );
        await userEvent.click(
            screen.getByRole('button', { name: 'Move under #120' }),
        );
        await expect(args.onMove).toHaveBeenCalled();
        await expect(screen.getByRole('dialog')).toBeVisible();
        await userEvent.click(
            screen.getByRole('button', { name: 'Pick another task' }),
        );
        await expect(
            await screen.findByRole('textbox', {
                name: 'Task number or name…',
            }),
        ).toBeVisible();
    },
};

/** Nothing it can go under. */
export const NoneFound: Story = {
    args: { search: fn(async () => []) },
    play: async ({ canvas }) => {
        await openDialog(canvas);
        await expect(
            await screen.findByText('No task it can go under.'),
        ).toBeVisible();
    },
};
