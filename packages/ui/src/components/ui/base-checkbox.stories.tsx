import { BaseCheckbox } from '@busypeople/ui/components/base-checkbox';
import { Label } from '@busypeople/ui/components/label';
import { cn } from '@busypeople/ui/lib/utils';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent } from 'storybook/test';

const meta: Meta<typeof BaseCheckbox> = {
    args: {
        onCheckedChange: fn(),
    },
    component: BaseCheckbox,
    tags: ['autodocs'],
    title: 'UI/BaseCheckbox',
};

export default meta;
type Story = StoryObj<typeof BaseCheckbox>;

export const Default: Story = {
    play: async function ({ canvas }) {
        const checkbox = canvas.getByRole('checkbox');

        await expect(checkbox).toBeInTheDocument();
        await expect(checkbox).toHaveAttribute('data-slot', 'checkbox');
        await expect(checkbox).toHaveAttribute('data-state', 'unchecked');
    },
};

export const Checked: Story = {
    args: { defaultChecked: true },
    play: async function ({ canvas }) {
        const checkbox = canvas.getByRole('checkbox');

        await expect(checkbox).toHaveAttribute('data-state', 'checked');

        const indicator = checkbox.querySelector(
            '[data-slot="checkbox-indicator"]',
        );

        await expect(indicator).toBeInTheDocument();
    },
};

export const Disabled: Story = {
    args: { disabled: true },
    play: async function ({ canvas }) {
        const checkbox = canvas.getByRole('checkbox');

        await expect(checkbox).toBeDisabled();
    },
};

export const DisabledChecked: Story = {
    args: { defaultChecked: true, disabled: true },
    play: async function ({ canvas }) {
        const checkbox = canvas.getByRole('checkbox');

        await expect(checkbox).toBeDisabled();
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

        await userEvent.click(checkbox);
        await expect(checkbox).toHaveAttribute('data-state', 'unchecked');
        await expect(args.onCheckedChange).toHaveBeenCalledWith(false);
    },
};

export const WithLabel: Story = {
    play: async function ({ canvas }) {
        const checkbox = canvas.getByRole('checkbox');
        const label = canvas.getByText('Accept terms');

        await expect(checkbox).toHaveAttribute('data-state', 'unchecked');

        await userEvent.click(label);
        await expect(checkbox).toHaveAttribute('data-state', 'checked');
    },
    render: function (args) {
        return (
            <div className={cn('flex', 'gap-2', 'items-center')}>
                <BaseCheckbox id="terms" {...args} />
                <Label htmlFor="terms">{`Accept terms`}</Label>
            </div>
        );
    },
};

export const WithClassName: Story = {
    args: { className: 'custom-class' },
    play: async function ({ canvas }) {
        const checkbox = canvas.getByRole('checkbox');

        await expect(checkbox).toHaveClass('custom-class');
    },
};
