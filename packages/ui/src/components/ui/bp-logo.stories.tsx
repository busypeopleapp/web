import BPLogo from '@busypeople/ui/components/bp-logo';

import type { Meta, StoryObj } from '@storybook/react-vite';

const meta: Meta<typeof BPLogo> = {
    argTypes: {
        duration: {
            control: { max: 3, min: 0.1, step: 0.1, type: 'range' },
        },
    },
    component: BPLogo,
    tags: ['autodocs'],
    title: 'UI/BPLogo',
};

export default meta;
type Story = StoryObj<typeof BPLogo>;

/** Default logo, animates on hover. */
export const Default: Story = {
    args: { className: 'size-12' },
};

/** Continuously animated logo (e.g. for loading states). */
export const Animated: Story = {
    args: { animate: true, className: 'size-12' },
};

/** Slow continuous animation. */
export const Slow: Story = {
    args: { animate: true, className: 'size-12', duration: 2 },
};

/** Fast continuous animation. */
export const Fast: Story = {
    args: { animate: true, className: 'size-12', duration: 0.3 },
};

/** Small size, as used in the sidebar. */
export const Small: Story = {
    args: { className: 'size-6' },
};

/** Large size. */
export const Large: Story = {
    args: { className: 'size-24' },
};
