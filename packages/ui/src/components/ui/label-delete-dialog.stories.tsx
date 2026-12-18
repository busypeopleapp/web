import { LabelDeleteDialog } from '@busypeople/ui/components/label-delete-dialog';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

const meta: Meta<typeof LabelDeleteDialog> = {
    args: {
        deletion: { items: 12, kind: 'category', name: 'priority', values: 3 },
        onConfirm: fn(() => Promise.resolve()),
        onOpenChange: fn(),
        scope: 'tasks',
    },
    component: LabelDeleteDialog,
    title: 'UI/LabelDeleteDialog',
};

export default meta;
type Story = StoryObj<typeof LabelDeleteDialog>;

/** A project's category: its values, the tasks losing it, its boards. */
export const Category: Story = {
    play: async ({ args, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const dialog = await body.findByRole('alertdialog');
        await expect(dialog).toHaveTextContent(
            'Delete the category “priority”?',
        );
        await expect(dialog).toHaveTextContent('Its 3 values go with it.');
        await expect(dialog).toHaveTextContent('12 tasks lose it.');
        await expect(dialog).toHaveTextContent(
            'Saved board filters using it drop it.',
        );
        await userEvent.click(
            within(dialog).getByRole('button', { name: 'Delete' }),
        );
        await expect(args.onConfirm).toHaveBeenCalledOnce();
        await waitFor(() =>
            expect(args.onOpenChange).toHaveBeenCalledWith(false),
        );
    },
};

/** A page value carried by none: no board note. */
export const PageValue: Story = {
    args: {
        deletion: {
            items: 0,
            kind: 'value',
            label: {
                category: { color: '#0f766e', name: 'area', short: null },
                value: { color: '#2563eb', name: 'api', short: null },
            },
        },
        scope: 'pages',
    },
    play: async ({ canvasElement }) => {
        const dialog = await within(
            canvasElement.ownerDocument.body,
        ).findByRole('alertdialog');
        await expect(dialog).toHaveTextContent('Delete this value?');
        // Once the dialog has faded in.
        await waitFor(() =>
            expect(within(dialog).getByLabelText('area::api')).toBeVisible(),
        );
        await expect(dialog).toHaveTextContent('No page carries it.');
        await expect(dialog).not.toHaveTextContent('board');
    },
};

/** It failed: said, and the dialog stays. */
export const Fails: Story = {
    args: { onConfirm: fn(() => Promise.reject(new Error('nope'))) },
    play: async ({ args, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const dialog = await body.findByRole('alertdialog');
        await userEvent.click(
            within(dialog).getByRole('button', { name: 'Delete' }),
        );
        await expect(
            await within(dialog).findByRole('alert'),
        ).toHaveTextContent('It could not be deleted. Try again.');
        await expect(args.onOpenChange).not.toHaveBeenCalled();
    },
};
