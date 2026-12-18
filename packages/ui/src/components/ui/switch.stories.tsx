import { Label } from '@busypeople/ui/components/label';
import { Switch } from '@busypeople/ui/components/switch';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent } from 'storybook/test';

const meta: Meta<typeof Switch> = {
    args: {
        onCheckedChange: fn(),
    },
    component: Switch,
    tags: ['autodocs'],
    title: 'UI/Switch',
};

export default meta;
type Story = StoryObj<typeof Switch>;

export const Default: Story = {
    play: async function ({ canvas }) {
        const toggle = canvas.getByRole('switch');

        await expect(toggle).toBeInTheDocument();
        await expect(toggle).toHaveAttribute('data-slot', 'switch');
        await expect(toggle).toHaveAttribute('data-state', 'unchecked');
    },
};

export const Checked: Story = {
    args: { defaultChecked: true },
    play: async function ({ canvas }) {
        const toggle = canvas.getByRole('switch');

        await expect(toggle).toHaveAttribute('data-state', 'checked');
    },
};

export const Disabled: Story = {
    args: { disabled: true },
    play: async function ({ canvas }) {
        const toggle = canvas.getByRole('switch');

        await expect(toggle).toBeDisabled();
    },
};

export const DisabledChecked: Story = {
    args: { defaultChecked: true, disabled: true },
    play: async function ({ canvas }) {
        const toggle = canvas.getByRole('switch');

        await expect(toggle).toBeDisabled();
        await expect(toggle).toHaveAttribute('data-state', 'checked');
    },
};

export const Small: Story = {
    args: { size: 'sm' },
    play: async function ({ canvas }) {
        const toggle = canvas.getByRole('switch');

        await expect(toggle).toHaveAttribute('data-size', 'sm');
    },
};

export const Toggle: Story = {
    play: async function ({ args, canvas }) {
        const toggle = canvas.getByRole('switch');

        await expect(toggle).toHaveAttribute('data-state', 'unchecked');

        await userEvent.click(toggle);
        await expect(toggle).toHaveAttribute('data-state', 'checked');
        await expect(args.onCheckedChange).toHaveBeenCalledWith(true);

        await userEvent.click(toggle);
        await expect(toggle).toHaveAttribute('data-state', 'unchecked');
        await expect(args.onCheckedChange).toHaveBeenCalledWith(false);
    },
};

export const WithLabel: Story = {
    play: async function ({ canvas }) {
        const toggle = canvas.getByRole('switch');
        const label = canvas.getByText('Airplane Mode');

        await expect(toggle).toBeInTheDocument();
        await expect(label).toBeInTheDocument();

        await userEvent.click(label);
        await expect(toggle).toHaveAttribute('data-state', 'checked');
    },
    render: function (args) {
        return (
            <div style={{ alignItems: 'center', display: 'flex', gap: 8 }}>
                <Switch id="with-label" {...args} />
                <Label htmlFor="with-label">Airplane Mode</Label>
            </div>
        );
    },
};
