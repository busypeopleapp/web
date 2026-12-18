import { CallVolumeFields } from '@busypeople/ui/components/call-volume-fields';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fireEvent, fn } from 'storybook/test';

const meta: Meta<typeof CallVolumeFields> = {
    args: { onChange: fn(), volumes: { calls: 1, notifications: 0.6 } },
    component: CallVolumeFields,
    title: 'UI/CallVolumeFields',
};

export default meta;
type Story = StoryObj<typeof CallVolumeFields>;

/** Two volumes apart: calls and notifications, in percent. */
export const TwoVolumes: Story = {
    play: async ({ args, canvas }) => {
        await expect(canvas.getByText('60 %')).toBeInTheDocument();
        fireEvent.change(canvas.getByLabelText(/Notifications volume/), {
            target: { value: '30' },
        });
        await expect(args.onChange).toHaveBeenCalledWith('notifications', 0.3);
        fireEvent.change(canvas.getByLabelText(/Calls volume/), {
            target: { value: '80' },
        });
        await expect(args.onChange).toHaveBeenCalledWith('calls', 0.8);
    },
};
