import { Button } from '@busypeople/ui/components/button';
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@busypeople/ui/components/dialog';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

const meta: Meta<typeof Dialog> = {
    component: Dialog,
    tags: ['autodocs'],
    title: 'UI/Dialog',
};

export default meta;
type Story = StoryObj<typeof Dialog>;

export const Default: Story = {
    play: async ({ canvas, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.click(canvas.getByRole('button', { name: 'Open' }));
        const dialog = await body.findByRole('dialog', { name: 'New group' });
        await expect(dialog).toHaveAccessibleDescription(
            'Pick the people to talk with.',
        );

        await userEvent.click(body.getByRole('button', { name: 'Close' }));
        await waitFor(() =>
            expect(body.queryByRole('dialog')).not.toBeInTheDocument(),
        );

        // Escape closes it too.
        await userEvent.click(canvas.getByRole('button', { name: 'Open' }));
        await body.findByRole('dialog');
        await userEvent.keyboard('{Escape}');
        await waitFor(() =>
            expect(body.queryByRole('dialog')).not.toBeInTheDocument(),
        );
    },
    render: () => (
        <Dialog>
            <DialogTrigger asChild>
                <Button>Open</Button>
            </DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>New group</DialogTitle>
                    <DialogDescription>
                        Pick the people to talk with.
                    </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                    <DialogClose asChild>
                        <Button variant="outline">Cancel</Button>
                    </DialogClose>
                    <Button>Create</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    ),
};
