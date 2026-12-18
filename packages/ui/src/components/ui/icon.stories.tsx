import { Icon } from '@busypeople/ui/components/icon';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';

function DefaultMarker(props: React.SVGProps<SVGSVGElement>) {
    return <svg {...props} data-testid="default-icon" />;
}
DefaultMarker.displayName = 'DefaultMarker';

const meta: Meta<typeof Icon> = {
    args: {
        default: DefaultMarker,
    },
    component: Icon,
    tags: ['autodocs'],
    title: 'UI/Icon',
};

export default meta;
type Story = StoryObj<typeof Icon>;

export const Default: Story = {
    play: async function ({ canvas }) {
        await expect(canvas.getByTestId('default-icon')).toBeInTheDocument();
    },
};

export const EmptyLucide: Story = {
    args: { lucide: '' },
    play: async function ({ canvas }) {
        await expect(canvas.getByTestId('default-icon')).toBeInTheDocument();
    },
};

export const InvalidLucide: Story = {
    args: { lucide: 'totally-not-a-real-icon' },
    play: async function ({ canvas }) {
        await expect(canvas.getByTestId('default-icon')).toBeInTheDocument();
    },
};

export const ValidLucide: Story = {
    args: { lucide: 'folder' },
    play: async function ({ canvasElement }) {
        await waitFor(() => {
            const svg = canvasElement.querySelector('svg.lucide');

            expect(svg).not.toBeNull();
            expect(svg).not.toHaveAttribute('data-testid', 'default-icon');
        });
    },
};

export const WithClassName: Story = {
    args: { className: 'custom-class' },
    play: async function ({ canvas }) {
        await expect(canvas.getByTestId('default-icon')).toHaveClass(
            'custom-class',
        );
    },
};

export const ClassNamePropagatesToLucide: Story = {
    args: { className: 'custom-class', lucide: 'folder' },
    play: async function ({ canvasElement }) {
        await waitFor(() => {
            const svg = canvasElement.querySelector('svg.lucide');

            expect(svg).not.toBeNull();
            expect(svg).toHaveClass('custom-class');
        });
    },
};
