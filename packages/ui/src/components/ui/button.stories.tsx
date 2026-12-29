import { Button } from '@busypeople/ui/components/button';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

const meta: Meta<typeof Button> = {
    args: {
        onClick: fn(),
    },
    argTypes: {
        size: {
            control: 'select',
            options: [
                'default',
                'sm',
                'xs',
                'lg',
                'icon',
                'icon-lg',
                'icon-sm',
                'icon-xs',
            ],
        },
        variant: {
            control: 'select',
            options: [
                'default',
                'destructive',
                'outline',
                'secondary',
                'ghost',
                'info',
                'link',
            ],
        },
    },
    component: Button,
    tags: ['autodocs'],
    title: 'UI/Button',
};

export default meta;
type Story = StoryObj<typeof Button>;

export const Default: Story = {
    args: { children: 'Button' },
    play: async function ({ canvas }) {
        const button = canvas.getByRole('button', { name: 'Button' });

        await expect(button).toBeInTheDocument();
        await expect(button).toHaveAttribute('data-slot', 'button');
        await expect(button).toHaveAttribute('data-variant', 'default');
        await expect(button).toHaveAttribute('data-size', 'default');
    },
};

export const Destructive: Story = {
    args: { children: 'Destructive', variant: 'destructive' },
    play: async function ({ canvas }) {
        const button = canvas.getByRole('button');

        await expect(button).toHaveClass('bg-destructive');
        await expect(button).toHaveAttribute('data-variant', 'destructive');
    },
};

export const Outline: Story = {
    args: { children: 'Outline', variant: 'outline' },
    play: async function ({ canvas }) {
        const button = canvas.getByRole('button');

        await expect(button).toHaveAttribute('data-variant', 'outline');
    },
};

export const Secondary: Story = {
    args: { children: 'Secondary', variant: 'secondary' },
};

export const Ghost: Story = {
    args: { children: 'Ghost', variant: 'ghost' },
};

export const Info: Story = {
    args: { children: 'Info', variant: 'info' },
};

export const Link: Story = {
    args: { children: 'Link', variant: 'link' },
};

export const Small: Story = {
    args: { children: 'Small', size: 'sm' },
    play: async function ({ canvas }) {
        const button = canvas.getByRole('button');

        await expect(button).toHaveClass('h-8');
        await expect(button).toHaveAttribute('data-size', 'sm');
    },
};

export const ExtraSmall: Story = {
    args: { children: 'XS', size: 'xs' },
};

export const Large: Story = {
    args: { children: 'Large', size: 'lg' },
    play: async function ({ canvas }) {
        const button = canvas.getByRole('button');

        await expect(button).toHaveAttribute('data-size', 'lg');
    },
};

export const Disabled: Story = {
    args: {
        children: 'Disabled',
        disabled: true,
    },
    play: async function ({ args, canvas }) {
        const button = canvas.getByRole('button');

        await expect(button).toBeDisabled();
        await expect(args.onClick).not.toHaveBeenCalled();
    },
};

export const WithClassName: Story = {
    args: { children: 'Styled', className: 'custom-class' },
    play: async function ({ canvas }) {
        const button = canvas.getByRole('button');

        await expect(button).toHaveClass('custom-class');
    },
};

export const ClickHandler: Story = {
    args: { children: 'Click me' },
    play: async function ({ args, canvas }) {
        const button = canvas.getByRole('button');

        await userEvent.click(button);
        await expect(args.onClick).toHaveBeenCalledOnce();
    },
};

export const AsChild: Story = {
    args: {
        asChild: true,
        children: <a href="/link">Link</a>,
    },
    play: async function ({ canvas }) {
        const link = canvas.getByRole('link', { name: 'Link' });

        await expect(link).toBeInTheDocument();
    },
};

export const ConfirmOnClick: Story = {
    args: {
        children: 'Delete',
        confirmOnClick: {
            message: 'The item will be permanently deleted.',
            title: 'Delete this item?',
        },
        variant: 'destructive',
    },
    play: async function ({ args, canvas, canvasElement }) {
        const trigger = canvas.getByRole('button', { name: 'Delete' });

        await userEvent.click(trigger);
        await expect(args.onClick).not.toHaveBeenCalled();

        const body = within(canvasElement.ownerDocument.body);

        await expect(body.getByText('Delete this item?')).toBeInTheDocument();
        await expect(
            body.getByText('The item will be permanently deleted.'),
        ).toBeInTheDocument();

        const confirm = body.getByRole('button', { name: 'Confirm' });

        await expect(confirm).toHaveClass('bg-destructive');

        await userEvent.click(confirm);
        await expect(args.onClick).toHaveBeenCalledOnce();
    },
};

/** A quiet (outline) button: its confirm is filled, readable in light mode. */
export const ConfirmOnClickOutline: Story = {
    args: {
        children: 'End',
        confirmOnClick: {},
        variant: 'outline',
    },
    play: async function ({ canvas, canvasElement }) {
        await userEvent.click(canvas.getByRole('button', { name: 'End' }));
        const confirm = within(canvasElement.ownerDocument.body).getByRole(
            'button',
            { name: 'Confirm' },
        );
        await expect(confirm).toHaveClass('bg-primary');
        await expect(confirm).toHaveClass('text-primary-foreground');
        await expect(confirm).not.toHaveClass('bg-background');
    },
};

export const ConfirmOnClickCancel: Story = {
    args: {
        children: 'Delete',
        confirmOnClick: {},
        variant: 'destructive',
    },
    play: async function ({ args, canvas, canvasElement }) {
        await userEvent.click(canvas.getByRole('button', { name: 'Delete' }));

        const body = within(canvasElement.ownerDocument.body);

        await expect(body.getByText('Are you sure?')).toBeInTheDocument();
        await expect(
            body.getByText('This action cannot be undone.'),
        ).toBeInTheDocument();

        await userEvent.click(body.getByRole('button', { name: 'Cancel' }));
        await expect(args.onClick).not.toHaveBeenCalled();

        await waitFor(() => {
            const content = canvasElement.ownerDocument.body.querySelector(
                '[data-slot="alert-dialog-content"]',
            );
            expect(content).not.toBeInTheDocument();
        });
    },
};
