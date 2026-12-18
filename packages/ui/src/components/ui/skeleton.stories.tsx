import { Skeleton } from '@busypeople/ui/components/skeleton';
import { cn } from '@busypeople/ui/lib/utils';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';

const meta: Meta<typeof Skeleton> = {
    component: Skeleton,
    tags: ['autodocs'],
    title: 'UI/Skeleton',
};

export default meta;
type Story = StoryObj<typeof Skeleton>;

export const Default: Story = {
    play: async function ({ canvasElement }) {
        const skeleton = canvasElement.querySelector('[data-slot="skeleton"]');
        await expect(skeleton).toBeInTheDocument();
        await expect(skeleton).toHaveClass('animate-pulse');
        await expect(skeleton).toHaveClass('bg-accent');
        await expect(skeleton).toHaveClass('rounded-md');
    },
    render: () => <Skeleton className={cn('h-4', 'w-48')} />,
};

export const Circle: Story = {
    play: async function ({ canvasElement }) {
        const skeleton = canvasElement.querySelector('[data-slot="skeleton"]');
        await expect(skeleton).toBeInTheDocument();
        await expect(skeleton).toHaveClass('rounded-full');
    },
    render: () => <Skeleton className={cn('size-12', 'rounded-full')} />,
};

export const CardPlaceholder: Story = {
    play: async function ({ canvasElement }) {
        const skeletons = canvasElement.querySelectorAll(
            '[data-slot="skeleton"]',
        );
        await expect(skeletons.length).toBe(3);

        for (const skeleton of skeletons) {
            await expect(skeleton).toHaveClass('animate-pulse');
        }
    },
    render: () => (
        <div className={cn('flex', 'items-center', 'gap-4')}>
            <Skeleton className={cn('size-12', 'rounded-full')} />
            <div className={cn('flex', 'flex-col', 'gap-2')}>
                <Skeleton className={cn('h-4', 'w-48')} />
                <Skeleton className={cn('h-4', 'w-32')} />
            </div>
        </div>
    ),
};

export const TextLines: Story = {
    play: async function ({ canvasElement }) {
        const skeletons = canvasElement.querySelectorAll(
            '[data-slot="skeleton"]',
        );
        await expect(skeletons.length).toBe(3);
    },
    render: () => (
        <div className={cn('flex', 'flex-col', 'gap-2')}>
            <Skeleton className={cn('h-4', 'w-full')} />
            <Skeleton className={cn('h-4', 'w-4/5')} />
            <Skeleton className={cn('h-4', 'w-3/5')} />
        </div>
    ),
};

export const WithClassName: Story = {
    play: async function ({ canvasElement }) {
        const skeleton = canvasElement.querySelector('[data-slot="skeleton"]');
        await expect(skeleton).toHaveClass('custom-class');
        await expect(skeleton).toHaveClass('animate-pulse');
    },
    render: () => <Skeleton className={cn('custom-class', 'h-8', 'w-24')} />,
};
