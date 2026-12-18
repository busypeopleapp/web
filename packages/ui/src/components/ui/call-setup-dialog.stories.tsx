import { CallSetupDialog } from '@busypeople/ui/components/call-setup-dialog';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

const meta: Meta<typeof CallSetupDialog> = {
    args: {
        backgrounds: <p>Backgrounds</p>,
        devices: {
            cameras: [{ id: 'cam-1', label: 'FaceTime HD Camera' }],
            microphones: [{ id: 'mic-1', label: 'MacBook Pro Microphone' }],
            speakers: [],
        },
        local: null,
        onCancel: fn(),
        onDevice: fn(),
        onJoin: fn(),
        open: true,
        problem: null,
        selected: {},
        video: true,
    },
    component: CallSetupDialog,
    title: 'UI/CallSetupDialog',
};

export default meta;
type Story = StoryObj<typeof CallSetupDialog>;

/** Remembered by default: joining keeps the choices for next calls. */
export const JoinRemembering: Story = {
    play: async ({ args, canvasElement }) => {
        const dialog = within(canvasElement.ownerDocument.body);
        await expect(
            await dialog.findByRole('checkbox', {
                name: 'Remember my choices for next calls',
            }),
        ).toBeChecked();
        await expect(dialog.getByText('Backgrounds')).toBeInTheDocument();
        await expect(dialog.getByLabelText('Camera')).toBeInTheDocument();
        await userEvent.click(dialog.getByRole('button', { name: 'Join' }));
        await expect(args.onJoin).toHaveBeenCalledWith(true);
    },
};

/** Unchecked: asked again next time. Cancelling leaves the call alone. */
export const AskAgain: Story = {
    play: async ({ args, canvasElement }) => {
        const dialog = within(canvasElement.ownerDocument.body);
        await userEvent.click(
            await dialog.findByRole('checkbox', {
                name: 'Remember my choices for next calls',
            }),
        );
        await userEvent.click(dialog.getByRole('button', { name: 'Join' }));
        await expect(args.onJoin).toHaveBeenCalledWith(false);
        await userEvent.click(dialog.getByRole('button', { name: 'Cancel' }));
        await expect(args.onCancel).toHaveBeenCalled();
    },
};

/** An audio call without a camera: no preview, nor camera or backgrounds. */
export const AudioCall: Story = {
    args: {
        problem: 'The camera or microphone is blocked.',
        video: false,
    },
    play: async ({ canvasElement }) => {
        const dialog = within(canvasElement.ownerDocument.body);
        await expect(
            await dialog.findByText('The camera or microphone is blocked.'),
        ).toBeInTheDocument();
        await expect(dialog.queryByLabelText('Camera')).toBeNull();
        await expect(dialog.queryByText('Backgrounds')).toBeNull();
        await expect(dialog.getByLabelText('Microphone')).toBeInTheDocument();
    },
};

/** A camera (here, a drawn one): shown as soon as the dialog opens. */
export const ShowsTheCamera: Story = {
    args: {
        local: (() => {
            const canvas = document.createElement('canvas');
            canvas.width = 64;
            canvas.height = 36;
            canvas.getContext('2d')!.fillRect(0, 0, 64, 36);
            return canvas.captureStream(5);
        })(),
    },
    play: async ({ args, canvasElement }) => {
        const dialog = within(canvasElement.ownerDocument.body);
        const video = (await dialog.findByLabelText(
            'Your camera',
        )) as HTMLVideoElement;
        await waitFor(() =>
            expect(
                (video.srcObject as MediaStream | null)?.getVideoTracks()[0],
            ).toBe(args.local!.getVideoTracks()[0]),
        );
    },
};
