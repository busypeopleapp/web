import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from '@busypeople/ui/components/alert-dialog';
import { Button } from '@busypeople/ui/components/button';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

const meta: Meta<typeof AlertDialog> = {
    component: AlertDialog,
    tags: ['autodocs'],
    title: 'UI/AlertDialog',
};

export default meta;
type Story = StoryObj<typeof AlertDialog>;

export const Default: Story = {
    play: async function ({ canvas, canvasElement }) {
        const trigger = canvas.getByRole('button', { name: 'Delete' });

        await expect(trigger).toBeInTheDocument();

        await userEvent.click(trigger);

        const body = within(canvasElement.ownerDocument.body);

        await expect(
            body.getByText('Are you absolutely sure?'),
        ).toBeInTheDocument();
        await expect(
            body.getByText('This action cannot be undone.'),
        ).toBeInTheDocument();

        const content = canvasElement.ownerDocument.body.querySelector(
            '[data-slot="alert-dialog-content"]',
        );
        await expect(content).toBeInTheDocument();
    },
    render: () => (
        <AlertDialog>
            <AlertDialogTrigger asChild>
                <Button variant="destructive">Delete</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>
                        Are you absolutely sure?
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                        This action cannot be undone.
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction>Continue</AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    ),
};

export const CancelDismisses: Story = {
    play: async function ({ canvas, canvasElement }) {
        await userEvent.click(canvas.getByRole('button', { name: 'Open' }));

        const body = within(canvasElement.ownerDocument.body);

        await userEvent.click(body.getByRole('button', { name: 'Cancel' }));

        await waitFor(() => {
            const content = canvasElement.ownerDocument.body.querySelector(
                '[data-slot="alert-dialog-content"]',
            );
            expect(content).not.toBeInTheDocument();
        });
    },
    render: () => (
        <AlertDialog>
            <AlertDialogTrigger asChild>
                <Button variant="outline">Open</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>Confirm</AlertDialogTitle>
                    <AlertDialogDescription>
                        Click cancel to close the dialog.
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction>Continue</AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    ),
};

export const DataSlots: Story = {
    play: async function ({ canvas, canvasElement }) {
        await userEvent.click(canvas.getByRole('button', { name: 'Open' }));

        const doc = canvasElement.ownerDocument.body;

        await expect(
            doc.querySelector('[data-slot="alert-dialog-overlay"]'),
        ).toBeInTheDocument();
        await expect(
            doc.querySelector('[data-slot="alert-dialog-content"]'),
        ).toBeInTheDocument();
        await expect(
            doc.querySelector('[data-slot="alert-dialog-header"]'),
        ).toBeInTheDocument();
        await expect(
            doc.querySelector('[data-slot="alert-dialog-title"]'),
        ).toBeInTheDocument();
        await expect(
            doc.querySelector('[data-slot="alert-dialog-description"]'),
        ).toBeInTheDocument();
        await expect(
            doc.querySelector('[data-slot="alert-dialog-footer"]'),
        ).toBeInTheDocument();
    },
    render: () => (
        <AlertDialog>
            <AlertDialogTrigger asChild>
                <Button variant="outline">Open</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>Title</AlertDialogTitle>
                    <AlertDialogDescription>Description</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction>Continue</AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    ),
};
