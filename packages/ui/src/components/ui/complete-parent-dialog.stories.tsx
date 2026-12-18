import { useState } from 'react';

import { Button } from '@busypeople/ui/components/button';
import {
    CompleteParentDialog,
    type ICompleteParent,
} from '@busypeople/ui/components/complete-parent-dialog';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, screen, userEvent, waitFor } from 'storybook/test';

const RELEASE: ICompleteParent = {
    id: 't120',
    name: 'Ship release 0.4',
    number: 120,
    openCount: 2,
    openSubTasks: [
        {
            id: 't122',
            name: 'Tag the build and publish the image',
            number: 122,
        },
        { id: 't124', name: 'Announce it on the blog', number: 124 },
    ],
};

/** A button opening the dialog, as a page asks before completing. */
const Harness = ({
    action,
    count,
    onChoose,
    parents,
}: {
    action?: 'close' | 'complete';
    count?: number;
    onChoose: (withSubTasks: boolean) => void;
    parents: ICompleteParent[];
}) => {
    const [open, setOpen] = useState(false);
    return (
        <>
            <Button onClick={() => setOpen(true)}>{'Complete'}</Button>
            <CompleteParentDialog
                action={action}
                count={count}
                open={open}
                parents={parents}
                onChoose={onChoose}
                onOpenChange={setOpen}
            />
        </>
    );
};

const meta: Meta<typeof Harness> = {
    args: { onChoose: fn(), parents: [RELEASE] },
    component: Harness,
    title: 'UI/CompleteParentDialog',
};

export default meta;
type Story = StoryObj<typeof Harness>;

const openDialog = async (canvas: { getByRole: typeof screen.getByRole }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Complete' }));
    const dialog = await screen.findByRole('alertdialog');
    await waitFor(() => expect(dialog).toBeVisible());
    return dialog;
};

/** One task: its open subtasks listed, "Complete all" sends them along. */
export const CompleteAll: Story = {
    play: async ({ args, canvas }) => {
        const dialog = await openDialog(canvas);
        await expect(dialog).toHaveTextContent(
            'Complete #120 Ship release 0.4?',
        );
        await expect(dialog).toHaveTextContent(
            '2 of its subtasks are still open:',
        );
        await expect(
            screen.getAllByRole('listitem').map((i) => i.textContent),
        ).toEqual([
            '#122Tag the build and publish the image',
            '#124Announce it on the blog',
        ]);
        await userEvent.click(
            screen.getByRole('button', { name: 'Complete all 3' }),
        );
        await expect(args.onChoose).toHaveBeenCalledWith(true);
        await waitFor(() =>
            expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument(),
        );
    },
};

/** Closing: asked the same way, "Close all 3" sends the subtasks along. */
export const CloseAll: Story = {
    args: { action: 'close' },
    play: async ({ args, canvas }) => {
        const dialog = await openDialog(canvas);
        await expect(dialog).toHaveTextContent('Close #120 Ship release 0.4?');
        await userEvent.click(
            screen.getByRole('button', { name: 'Close all 3' }),
        );
        await expect(args.onChoose).toHaveBeenCalledWith(true);
    },
};

/** "Only #120" completes the task alone. */
export const OnlyTheTask: Story = {
    play: async ({ args, canvas }) => {
        await openDialog(canvas);
        await userEvent.click(
            screen.getByRole('button', { name: 'Only #120' }),
        );
        await expect(args.onChoose).toHaveBeenCalledWith(false);
    },
};

/**
 * Opened from a page's button: the button lets go of the focus before the
 * page is hidden from assistive technologies, and gets it back on close.
 */
export const FocusReturns: Story = {
    play: async ({ canvas }) => {
        const button = canvas.getByRole('button', { name: 'Complete' });
        await openDialog(canvas);
        const active = document.activeElement;
        await expect(active?.closest('[aria-hidden="true"]')).toBeNull();
        await expect(button).not.toHaveFocus();
        await userEvent.keyboard('{Escape}');
        await waitFor(() => expect(button).toHaveFocus());
    },
};

/** Escape completes nothing. */
export const Cancelled: Story = {
    play: async ({ args, canvas }) => {
        await openDialog(canvas);
        await userEvent.keyboard('{Escape}');
        await waitFor(() =>
            expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument(),
        );
        await expect(args.onChoose).not.toHaveBeenCalled();
    },
};

/** Many open subtasks: the first five listed, the rest counted. */
export const ManyOpen: Story = {
    args: {
        parents: [
            {
                ...RELEASE,
                openCount: 7,
                openSubTasks: Array.from({ length: 7 }, (_, i) => ({
                    id: `s${i}`,
                    name: `Step ${i + 1}`,
                    number: 130 + i,
                })),
            },
        ],
    },
    play: async ({ canvas }) => {
        await openDialog(canvas);
        const items = screen.getAllByRole('listitem');
        await expect(items).toHaveLength(6);
        await expect(items[5]).toHaveTextContent('and 2 more');
        await expect(
            screen.getByRole('button', { name: 'Complete all 8' }),
        ).toBeVisible();
    },
};

/** A long subtask name is truncated: the dialog and its buttons keep their width. */
export const LongName: Story = {
    args: {
        parents: [
            {
                ...RELEASE,
                openCount: 1,
                openSubTasks: [
                    {
                        id: 't126',
                        name: 'Keep the mask on the GPU and composite it in WebGL, then measure the segmenter on the CPU delegate on every device we support',
                        number: 126,
                    },
                ],
            },
        ],
    },
    play: async ({ canvas }) => {
        const dialog = await openDialog(canvas);
        const box = dialog.getBoundingClientRect();
        for (const el of [
            screen.getByRole('list'),
            screen.getByRole('button', { name: 'Complete all 2' }),
        ]) {
            await expect(el.getBoundingClientRect().right).toBeLessThanOrEqual(
                box.right,
            );
        }
    },
};

/** Subtasks not loaded: only their count. */
export const CountOnly: Story = {
    args: { parents: [{ ...RELEASE, openSubTasks: undefined }] },
    play: async ({ canvas }) => {
        const dialog = await openDialog(canvas);
        await expect(dialog).toHaveTextContent(
            '2 of its subtasks are still open.',
        );
        await expect(screen.queryByRole('list')).not.toBeInTheDocument();
    },
};

/** A bulk completion: four tasks, two of them with open subtasks. */
export const Bulk: Story = {
    args: {
        count: 4,
        parents: [
            { ...RELEASE, openSubTasks: undefined },
            { id: 't140', name: 'Migrate', number: 140, openCount: 3 },
        ],
    },
    play: async ({ args, canvas }) => {
        const dialog = await openDialog(canvas);
        await expect(dialog).toHaveTextContent('Complete 4 tasks?');
        await expect(dialog).toHaveTextContent(
            '5 of their subtasks are still open.',
        );
        await userEvent.click(
            screen.getByRole('button', { name: 'Only the selected tasks' }),
        );
        await expect(args.onChoose).toHaveBeenCalledWith(false);
    },
};
