import { CallDevicesMenu } from '@busypeople/ui/components/call-devices-menu';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';

const meta: Meta<typeof CallDevicesMenu> = {
    args: {
        devices: {
            cameras: [{ id: 'cam-1', label: 'FaceTime HD Camera' }],
            microphones: [
                { id: 'mic-1', label: 'MacBook Pro Microphone' },
                { id: 'mic-2', label: '' },
            ],
            speakers: [{ id: 'spk-1', label: 'External Headphones' }],
        },
        onSelect: fn(),
        selected: { microphone: 'mic-1' },
        video: true,
    },
    component: CallDevicesMenu,
    title: 'UI/CallDevicesMenu',
};

export default meta;
type Story = StoryObj<typeof CallDevicesMenu>;

/**
 * Microphone, camera and speaker, each with the system default; a device
 * without a name is numbered; picking one says which.
 */
export const PicksADevice: Story = {
    play: async ({ args, canvas, canvasElement }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'Devices' }));
        const menu = within(canvasElement.ownerDocument.body);
        await expect(
            await menu.findByRole('menuitemradio', {
                name: 'MacBook Pro Microphone',
            }),
        ).toHaveAttribute('aria-checked', 'true');
        await expect(menu.getByText('Speaker')).toBeInTheDocument();
        await expect(
            menu.getAllByRole('menuitemradio', { name: 'System default' }),
        ).toHaveLength(3);
        await userEvent.click(
            menu.getByRole('menuitemradio', { name: 'Microphone 2' }),
        );
        await expect(args.onSelect).toHaveBeenCalledWith('microphone', 'mic-2');
    },
};

/** An audio call, in a browser that can't pick the speaker: microphones only. */
export const MicrophoneOnly: Story = {
    args: {
        devices: {
            cameras: [{ id: 'cam-1', label: 'Camera' }],
            microphones: [{ id: 'mic-1', label: 'Microphone' }],
            speakers: [],
        },
        video: false,
    },
    play: async ({ args, canvas, canvasElement }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'Devices' }));
        const menu = within(canvasElement.ownerDocument.body);
        await userEvent.click(
            await menu.findByRole('menuitemradio', { name: 'System default' }),
        );
        await expect(args.onSelect).toHaveBeenCalledWith(
            'microphone',
            undefined,
        );
        await expect(menu.queryByText('Camera')).toBeNull();
        await expect(menu.queryByText('Speaker')).toBeNull();
    },
};
