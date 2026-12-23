import { useState } from 'react';

import { Button } from '@busypeople/ui/components/button';
import { ProjectDeleteDialog } from '@busypeople/ui/components/project-delete-dialog';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, screen, userEvent, waitFor } from 'storybook/test';

/** A button opening the dialog, as the project's settings do. */
const Harness = ({ onConfirm }: { onConfirm: () => Promise<void> }) => {
    const [open, setOpen] = useState(false);
    return (
        <>
            <Button onClick={() => setOpen(true)}>{'Delete project'}</Button>
            <ProjectDeleteDialog
                open={open}
                projectName="Website"
                onConfirm={onConfirm}
                onOpenChange={setOpen}
            />
        </>
    );
};

const meta: Meta<typeof Harness> = {
    args: { onConfirm: fn(async () => {}) },
    component: Harness,
    title: 'UI/ProjectDeleteDialog',
};

export default meta;
type Story = StoryObj<typeof Harness>;

const openDialog = async (canvas: { getByRole: typeof screen.getByRole }) => {
    await userEvent.click(
        canvas.getByRole('button', { name: 'Delete project' }),
    );
    const dialog = await screen.findByRole('alertdialog');
    await waitFor(() => expect(dialog).toBeVisible());
    return dialog;
};

/** The name typed: the project is deleted, the dialog closes. */
export const Deletes: Story = {
    play: async ({ args, canvas }) => {
        const dialog = await openDialog(canvas);
        await expect(dialog).toHaveTextContent('Delete the project Website?');
        // The server doesn't delete the pages with the rest.
        await expect(dialog).toHaveTextContent(
            'The pages in its folder go to the trash',
        );
        const confirm = screen.getByRole('button', {
            name: 'Delete the project',
        });
        await expect(confirm).toBeDisabled();
        await userEvent.type(
            screen.getByLabelText('Type Website to confirm'),
            'Website ',
        );
        await expect(confirm).toBeEnabled();
        await userEvent.click(confirm);
        await expect(args.onConfirm).toHaveBeenCalledOnce();
        await waitFor(() =>
            expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument(),
        );
    },
};

/** Another name: nothing can be deleted. */
export const WrongName: Story = {
    play: async ({ args, canvas }) => {
        await openDialog(canvas);
        await userEvent.type(
            screen.getByLabelText('Type Website to confirm'),
            'website',
        );
        await expect(
            screen.getByRole('button', { name: 'Delete the project' }),
        ).toBeDisabled();
        await userEvent.keyboard('{Enter}');
        await expect(args.onConfirm).not.toHaveBeenCalled();
    },
};

/** A failure is said, and the dialog stays open. */
export const Fails: Story = {
    args: { onConfirm: fn(() => Promise.reject(new Error('no'))) },
    play: async ({ canvas }) => {
        await openDialog(canvas);
        await userEvent.type(
            screen.getByLabelText('Type Website to confirm'),
            'Website',
        );
        await userEvent.click(
            screen.getByRole('button', { name: 'Delete the project' }),
        );
        await expect(await screen.findByRole('alert')).toHaveTextContent(
            'The project could not be deleted.',
        );
        await expect(screen.getByRole('alertdialog')).toBeVisible();
    },
};
