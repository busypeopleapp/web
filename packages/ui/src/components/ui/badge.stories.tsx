import { Badge } from '@busypeople/ui/components/badge';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';

const meta: Meta<typeof Badge> = {
    argTypes: {
        variant: {
            control: 'select',
            options: [
                'default',
                'destructive',
                'ghost',
                'link',
                'outline',
                'secondary',
            ],
        },
    },
    component: Badge,
    tags: ['autodocs'],
    title: 'UI/Badge',
};

export default meta;
type Story = StoryObj<typeof Badge>;

export const Default: Story = {
    args: { children: 'Badge' },
    play: async function ({ canvas }) {
        const badge = canvas.getByText('Badge');

        await expect(badge).toBeInTheDocument();
        await expect(badge).toHaveClass('bg-primary');
        await expect(badge).toHaveAttribute('data-slot', 'badge');
        await expect(badge).toHaveAttribute('data-variant', 'default');
    },
};

export const Destructive: Story = {
    args: { children: 'Destructive', variant: 'destructive' },
    play: async function ({ canvas }) {
        const badge = canvas.getByText('Destructive');

        await expect(badge).toHaveClass('bg-destructive');
        await expect(badge).toHaveAttribute('data-variant', 'destructive');
    },
};

export const Outline: Story = {
    args: { children: 'Outline', variant: 'outline' },
    play: async function ({ canvas }) {
        const badge = canvas.getByText('Outline');

        await expect(badge).toHaveClass('border-border');
        await expect(badge).toHaveAttribute('data-variant', 'outline');
    },
};

export const Secondary: Story = {
    args: { children: 'Secondary', variant: 'secondary' },
    play: async function ({ canvas }) {
        const badge = canvas.getByText('Secondary');

        await expect(badge).toHaveClass('bg-secondary');
    },
};

export const Ghost: Story = {
    args: { children: 'Ghost', variant: 'ghost' },
};

export const Link: Story = {
    args: { children: 'Link', variant: 'link' },
};

export const WithClassName: Story = {
    args: { children: 'Styled', className: 'custom-class' },
    play: async function ({ canvas }) {
        const badge = canvas.getByText('Styled');

        await expect(badge).toHaveClass('custom-class');
    },
};

export const AsChild: Story = {
    args: {
        asChild: true,
        children: <a href="/link">Link Badge</a>,
    },
    play: async function ({ canvas }) {
        const link = canvas.getByRole('link', { name: 'Link Badge' });

        await expect(link).toBeInTheDocument();
    },
};
