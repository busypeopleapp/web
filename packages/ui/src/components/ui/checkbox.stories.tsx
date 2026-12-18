import { Checkbox } from '@busypeople/ui/components/checkbox';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent } from 'storybook/test';

const meta: Meta<typeof Checkbox> = {
    args: {
        onCheckedChange: fn(),
    },
    component: Checkbox,
    tags: ['autodocs'],
    title: 'UI/Checkbox',
};

export default meta;
type Story = StoryObj<typeof Checkbox>;

export const Default: Story = {
    play: async function ({ canvas }) {
        const checkbox = canvas.getByRole('checkbox');

        await expect(checkbox).toBeInTheDocument();
    },
};

export const Checked: Story = {
    args: { defaultChecked: true },
    play: async function ({ canvas }) {
        const checkbox = canvas.getByRole('checkbox');

        await expect(checkbox).toHaveAttribute('data-state', 'checked');
    },
};

export const Toggle: Story = {
    play: async function ({ args, canvas }) {
        const checkbox = canvas.getByRole('checkbox');

        await expect(checkbox).toHaveAttribute('data-state', 'unchecked');

        await userEvent.click(checkbox);
        await expect(checkbox).toHaveAttribute('data-state', 'checked');
        await expect(args.onCheckedChange).toHaveBeenCalledWith(true);
    },
};

export const Disabled: Story = {
    args: { disabled: true },
    play: async function ({ canvas }) {
        const checkbox = canvas.getByRole('checkbox');

        await expect(checkbox).toBeDisabled();
    },
};

export const WithClassName: Story = {
    args: { className: 'custom-class' },
    play: async function ({ canvas }) {
        const checkbox = canvas.getByRole('checkbox');

        await expect(checkbox).toHaveClass('custom-class');
    },
};
