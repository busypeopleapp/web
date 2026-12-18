import { ScrollArea, ScrollBar } from '@busypeople/ui/components/scroll-area';
import { Separator } from '@busypeople/ui/components/separator';
import { cn } from '@busypeople/ui/lib/utils';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';

const meta: Meta<typeof ScrollArea> = {
    component: ScrollArea,
    tags: ['autodocs'],
    title: 'UI/ScrollArea',
};

export default meta;
type Story = StoryObj<typeof ScrollArea>;

const tags = Array.from({ length: 50 }, (_, i) => `v1.${i}.0`);

const paragraphs = [
    'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.',
    'Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.',
    'Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur.',
    'Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.',
    'Sed ut perspiciatis unde omnis iste natus error sit voluptatem accusantium doloremque laudantium.',
];

export const Default: Story = {
    play: async function ({ canvasElement }) {
        const canvas = within(canvasElement);

        const scrollArea = canvasElement.querySelector(
            '[data-slot="scroll-area"]',
        );
        await expect(scrollArea).toBeInTheDocument();

        const viewport = canvasElement.querySelector(
            '[data-slot="scroll-area-viewport"]',
        );
        await expect(viewport).toBeInTheDocument();

        await expect(canvas.getByText('Tags')).toBeInTheDocument();
        await expect(canvas.getByText('v1.0.0')).toBeInTheDocument();
    },
    render: () => (
        <ScrollArea className={cn('border', 'h-72', 'rounded-md', 'w-48')}>
            <div className="p-4">
                <h4
                    className={cn(
                        'font-medium',
                        'leading-none',
                        'mb-4',
                        'text-sm',
                    )}
                >
                    Tags
                </h4>
                {tags.map((tag) => (
                    <div key={tag}>
                        <div className="text-sm">{tag}</div>
                        <Separator className="my-2" />
                    </div>
                ))}
            </div>
        </ScrollArea>
    ),
};

export const Horizontal: Story = {
    play: async function ({ canvasElement }) {
        const canvas = within(canvasElement);

        await expect(canvas.getByText('Item 1')).toBeInTheDocument();

        const scrollArea = canvasElement.querySelector(
            '[data-slot="scroll-area"]',
        );
        await expect(scrollArea).toBeInTheDocument();
    },
    render: () => (
        <ScrollArea
            className={cn('border', 'rounded-md', 'w-96', 'whitespace-nowrap')}
        >
            <div className={cn('flex', 'gap-4', 'p-4', 'w-max')}>
                {Array.from({ length: 20 }, (_, i) => (
                    <div
                        className={cn(
                            'border',
                            'flex',
                            'h-24',
                            'items-center',
                            'justify-center',
                            'rounded-md',
                            'shrink-0',
                            'w-36',
                        )}
                        key={i}
                    >
                        Item {i + 1}
                    </div>
                ))}
            </div>
            <ScrollBar orientation="horizontal" />
        </ScrollArea>
    ),
};

export const LongContent: Story = {
    play: async function ({ canvasElement }) {
        const canvas = within(canvasElement);

        await expect(
            canvas.getByText(/Lorem ipsum dolor sit amet/),
        ).toBeInTheDocument();

        const viewport = canvasElement.querySelector(
            '[data-slot="scroll-area-viewport"]',
        );
        await expect(viewport).toBeInTheDocument();
    },
    render: () => (
        <ScrollArea
            className={cn('border', 'h-48', 'p-4', 'rounded-md', 'w-80')}
        >
            <div className="space-y-4">
                {paragraphs.map((text, i) => (
                    <p className="text-sm" key={i}>
                        {text}
                    </p>
                ))}
            </div>
        </ScrollArea>
    ),
};

export const WithClassName: Story = {
    play: async function ({ canvasElement }) {
        const scrollArea = canvasElement.querySelector(
            '[data-slot="scroll-area"]',
        );
        await expect(scrollArea).toHaveClass('custom-class');
    },
    render: () => (
        <ScrollArea
            className={cn(
                'border',
                'custom-class',
                'h-48',
                'rounded-md',
                'w-48',
            )}
        >
            <div className="p-4">
                <p className="text-sm">Content</p>
            </div>
        </ScrollArea>
    ),
};

export const DataSlots: Story = {
    play: async function ({ canvasElement }) {
        await expect(
            canvasElement.querySelector('[data-slot="scroll-area"]'),
        ).toBeInTheDocument();
        await expect(
            canvasElement.querySelector('[data-slot="scroll-area-viewport"]'),
        ).toBeInTheDocument();
    },
    render: () => (
        <ScrollArea className={cn('border', 'h-48', 'rounded-md', 'w-48')}>
            <div className="p-4">
                {tags.slice(0, 20).map((tag) => (
                    <div className="text-sm" key={tag}>
                        {tag}
                    </div>
                ))}
            </div>
            <ScrollBar orientation="horizontal" />
        </ScrollArea>
    ),
};

/** Shows bottom "..." when content overflows, no top "..." initially. */
export const OverflowIndicatorBottom: Story = {
    play: async function ({ canvasElement }) {
        const indicators = () =>
            canvasElement.querySelectorAll(
                '[data-slot="scroll-area-overflow"]',
            );

        await waitFor(() => {
            expect(indicators().length).toBe(1);
        });
    },
    render: () => (
        <ScrollArea
            className={cn('border', 'h-48', 'rounded-md', 'w-48')}
            overflowIndicator
        >
            <div className={cn('flex', 'flex-col', 'gap-1', 'p-4')}>
                {tags.slice(0, 20).map((tag) => (
                    <div className={cn('text-sm')} key={tag}>
                        {tag}
                    </div>
                ))}
            </div>
        </ScrollArea>
    ),
};

/** Shows top "..." after scrolling down. */
export const OverflowIndicatorTop: Story = {
    play: async function ({ canvasElement }) {
        const viewport = canvasElement.querySelector(
            '[data-slot="scroll-area-viewport"]',
        );

        // Scroll to bottom
        viewport!.scrollTop = viewport!.scrollHeight;

        const indicators = () =>
            canvasElement.querySelectorAll(
                '[data-slot="scroll-area-overflow"]',
            );

        await waitFor(() => {
            expect(indicators().length).toBe(1);
        });
    },
    render: () => (
        <ScrollArea
            className={cn('border', 'h-48', 'rounded-md', 'w-48')}
            overflowIndicator
        >
            <div className={cn('flex', 'flex-col', 'gap-1', 'p-4')}>
                {tags.slice(0, 20).map((tag) => (
                    <div className={cn('text-sm')} key={tag}>
                        {tag}
                    </div>
                ))}
            </div>
        </ScrollArea>
    ),
};

/** Shows both "..." when scrolled to the middle. */
export const OverflowIndicatorBoth: Story = {
    play: async function ({ canvasElement }) {
        const viewport = canvasElement.querySelector(
            '[data-slot="scroll-area-viewport"]',
        );

        const indicators = () =>
            canvasElement.querySelectorAll(
                '[data-slot="scroll-area-overflow"]',
            );

        // Scroll a middle item into view so both sentinels are out of view
        const items = viewport!.querySelectorAll(
            '[data-slot="scroll-area-viewport"] > div > div',
        );
        const middleItem = items[Math.floor(items.length / 2)];
        middleItem?.scrollIntoView({ block: 'center' });

        await waitFor(() => {
            expect(indicators().length).toBe(2);
        });
    },
    render: () => (
        <ScrollArea
            className={cn('border', 'h-48', 'rounded-md', 'w-48')}
            overflowIndicator
        >
            <div className={cn('flex', 'flex-col', 'gap-1', 'p-4')}>
                {tags.map((tag) => (
                    <div className={cn('text-sm')} key={tag}>
                        {tag}
                    </div>
                ))}
            </div>
        </ScrollArea>
    ),
};

/** No "..." when content fits without overflow. */
export const OverflowIndicatorNoOverflow: Story = {
    play: async function ({ canvasElement }) {
        // Wait a tick for IntersectionObserver to settle
        await waitFor(() => {
            const indicators = canvasElement.querySelectorAll(
                '[data-slot="scroll-area-overflow"]',
            );
            expect(indicators.length).toBe(0);
        });
    },
    render: () => (
        <ScrollArea
            className={cn('border', 'h-48', 'rounded-md', 'w-48')}
            overflowIndicator
        >
            <div className={cn('p-4')}>
                <div className={cn('text-sm')}>Short content</div>
            </div>
        </ScrollArea>
    ),
};
