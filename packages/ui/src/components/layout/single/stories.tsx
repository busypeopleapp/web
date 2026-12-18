import React from 'react';

import { SingleLayout } from '@busypeople/ui/layout/single';
import { cn } from '@busypeople/ui/lib/utils';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';

const meta: Meta<typeof SingleLayout> = {
    component: SingleLayout,
    title: 'Layout/SingleLayout',
};

export default meta;
type Story = StoryObj<typeof SingleLayout>;

export const Default: Story = {
    args: {
        content: <h1>Main content</h1>,
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(canvas.getByRole('main')).toHaveTextContent(
            'Main content',
        );
        await expect(canvas.queryByRole('banner')).not.toBeInTheDocument();
        await expect(canvas.queryByRole('contentinfo')).not.toBeInTheDocument();
    },
};

export const WithNavbar: Story = {
    args: {
        content: <h1>Main content</h1>,
        navbar: (
            <nav className={cn('container', 'flex', 'h-14', 'items-center')}>
                Navbar
            </nav>
        ),
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(canvas.getByRole('banner')).toHaveTextContent('Navbar');
        await expect(canvas.queryByRole('contentinfo')).not.toBeInTheDocument();
    },
};

export const WithFooter: Story = {
    args: {
        content: <h1>Main content</h1>,
        footer: <div className={cn('container', 'py-6')}>Footer</div>,
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(canvas.getByRole('contentinfo')).toHaveTextContent(
            'Footer',
        );
        await expect(canvas.queryByRole('banner')).not.toBeInTheDocument();
    },
};

export const Complete: Story = {
    args: {
        content: <h1>Main content</h1>,
        footer: <div className={cn('container', 'py-6')}>Footer</div>,
        navbar: (
            <nav className={cn('container', 'flex', 'h-14', 'items-center')}>
                Navbar
            </nav>
        ),
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(canvas.getByRole('banner')).toHaveTextContent('Navbar');
        await expect(canvas.getByRole('main')).toHaveTextContent(
            'Main content',
        );
        await expect(canvas.getByRole('contentinfo')).toHaveTextContent(
            'Footer',
        );
    },
};

export const WithClassName: Story = {
    args: {
        className: cn('custom-class'),
        content: <h1>Main content</h1>,
    },
    play: async ({ canvasElement }) => {
        const main = within(canvasElement).getByRole('main');
        await expect(main.parentElement).toHaveClass('custom-class');
    },
};

export const WithContentClassName: Story = {
    args: {
        content: <h1>Main content</h1>,
        contentClassName: cn('bg-transparent'),
    },
    play: async ({ canvasElement }) => {
        const box = within(canvasElement).getByRole('heading').parentElement;
        await expect(box).toHaveClass('bg-transparent');
        await expect(box).not.toHaveClass('bg-background');
    },
};

export const Plain: Story = {
    args: {
        content: <h1>Main content</h1>,
        plain: true,
    },
    play: async ({ canvasElement }) => {
        const main = within(canvasElement).getByRole('main');
        await expect(main.parentElement).toHaveClass('bg-muted');
        await expect(
            canvasElement.querySelector('canvas'),
        ).not.toBeInTheDocument();
    },
};
