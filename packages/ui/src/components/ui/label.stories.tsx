import { Input } from '@busypeople/ui/components/input';
import { Label } from '@busypeople/ui/components/label';
import { cn } from '@busypeople/ui/lib/utils';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent } from 'storybook/test';

const meta: Meta<typeof Label> = {
    component: Label,
    tags: ['autodocs'],
    title: 'UI/Label',
};

export default meta;
type Story = StoryObj<typeof Label>;

export const Default: Story = {
    args: { children: 'Email address' },
    play: async function ({ canvas }) {
        const label = canvas.getByText('Email address');

        await expect(label).toBeInTheDocument();
        await expect(label).toHaveAttribute('data-slot', 'label');
    },
};

export const WithInput: Story = {
    play: async function ({ canvas }) {
        const label = canvas.getByText('Email');
        const input = canvas.getByRole('textbox');

        await expect(label).toHaveAttribute('for', 'email');
        await expect(input).toHaveAttribute('id', 'email');

        await userEvent.click(label);
        await expect(input).toHaveFocus();
    },
    render: function () {
        return (
            <div className={cn('space-y-2')}>
                <Label htmlFor="email">{`Email`}</Label>
                <Input id="email" placeholder="you@example.com" type="email" />
            </div>
        );
    },
};

export const PeerDisabled: Story = {
    play: async function ({ canvas }) {
        const label = canvas.getByText('Disabled field');

        await expect(label).toBeInTheDocument();
        await expect(label).toHaveClass('peer-disabled:opacity-50');
    },
    render: function () {
        return (
            <div className={cn('space-y-2')}>
                <Input
                    className={cn('peer')}
                    disabled
                    id="disabled-input"
                    placeholder="Disabled"
                />
                <Label htmlFor="disabled-input">{`Disabled field`}</Label>
            </div>
        );
    },
};

export const WithClassName: Story = {
    args: { children: 'Custom label', className: 'custom-class' },
    play: async function ({ canvas }) {
        const label = canvas.getByText('Custom label');

        await expect(label).toHaveClass('custom-class');
    },
};
