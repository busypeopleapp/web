import { KeyboardShortcuts } from '@busypeople/ui/components/keyboard-shortcuts';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor, within } from 'storybook/test';

const meta: Meta<typeof KeyboardShortcuts> = {
    args: { onOpenChange: fn(), open: true },
    component: KeyboardShortcuts,
    title: 'UI/KeyboardShortcuts',
};

export default meta;
type Story = StoryObj<typeof KeyboardShortcuts>;

export const Default: Story = {
    play: async ({ canvasElement }) => {
        const page = within(canvasElement.ownerDocument.body);
        const dialog = await page.findByRole('dialog', {
            name: 'Keyboard shortcuts',
        });
        // It fades in: visible once the animation has started.
        await waitFor(() => expect(dialog).toBeVisible());
        for (const title of [
            'Anywhere',
            'In the palette',
            'Narrow the palette',
            'Writing a comment',
        ]) {
            await expect(page.getByText(title)).toBeVisible();
        }
        await expect(page.getByText('A task by its number')).toBeVisible();
    },
};
