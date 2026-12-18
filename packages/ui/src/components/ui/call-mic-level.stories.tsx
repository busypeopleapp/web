import { CallMicLevel } from '@busypeople/ui/components/call-mic-level';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';

const meta: Meta<typeof CallMicLevel> = {
    args: { stream: null },
    component: CallMicLevel,
    title: 'UI/CallMicLevel',
};

export default meta;
type Story = StoryObj<typeof CallMicLevel>;

/** Without a microphone: an empty meter. */
export const Silent: Story = {
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('meter', { name: 'Microphone level' }),
        ).toHaveAttribute('aria-valuenow', '0');
    },
};
