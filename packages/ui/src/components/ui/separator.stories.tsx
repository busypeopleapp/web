import { Separator } from '@busypeople/ui/components/separator';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';

const meta: Meta<typeof Separator> = {
    argTypes: {
        orientation: {
            control: 'select',
            options: ['horizontal', 'vertical'],
        },
    },
    component: Separator,
    tags: ['autodocs'],
    title: 'UI/Separator',
};

export default meta;
type Story = StoryObj<typeof Separator>;

export const Horizontal: Story = {
    play: async function ({ canvas }) {
        const separator = canvas.getByRole('none');

        await expect(separator).toBeInTheDocument();
        await expect(separator).toHaveAttribute('data-slot', 'separator');
        await expect(separator).toHaveAttribute(
            'data-orientation',
            'horizontal',
        );
    },
};

export const Vertical: Story = {
    args: { orientation: 'vertical' },
    decorators: [
        (Story) => (
            <div style={{ display: 'flex', height: 48 }}>
                <Story />
            </div>
        ),
    ],
    play: async function ({ canvas }) {
        const separator = canvas.getByRole('none');

        await expect(separator).toHaveAttribute('data-orientation', 'vertical');
    },
};

export const NonDecorative: Story = {
    args: { decorative: false },
    play: async function ({ canvas }) {
        const separator = canvas.getByRole('separator');

        await expect(separator).toBeInTheDocument();
        await expect(separator).toHaveAttribute(
            'data-orientation',
            'horizontal',
        );
    },
};

export const WithClassName: Story = {
    args: { className: 'custom-class' },
    play: async function ({ canvas }) {
        const separator = canvas.getByRole('none');

        await expect(separator).toHaveClass('custom-class');
    },
};

export const BetweenContent: Story = {
    play: async function ({ canvas }) {
        await expect(canvas.getByText('Above')).toBeInTheDocument();
        await expect(canvas.getByText('Below')).toBeInTheDocument();
        await expect(canvas.getByRole('none')).toBeInTheDocument();
    },
    render: () => (
        <div>
            <p>Above</p>
            <Separator className="my-4" />
            <p>Below</p>
        </div>
    ),
};
