import * as React from 'react';

import { RecorderProblem } from '@busypeople/ui/components/chat-voice-recorder';
import useVoiceRecorder from '@busypeople/ui/hooks/chats/use-voice-recorder';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent } from 'storybook/test';

/**
 * Replaces `getUserMedia`: it throws `error` (a `DOMException` name), or
 * gives a silent microphone when `null`. Its cleanup puts it back.
 */
function mockMicrophone(error: null | string) {
    const media = navigator.mediaDevices;
    const own = media.getUserMedia.bind(media);
    const audio = new AudioContext();
    media.getUserMedia = () =>
        error
            ? Promise.reject(new DOMException('Could not start', error))
            : Promise.resolve(audio.createMediaStreamDestination().stream);
    return () => {
        media.getUserMedia = own;
        void audio.close();
    };
}

const Harness = () => {
    const recorder = useVoiceRecorder();
    return (
        <div>
            <button type="button" onClick={() => void recorder.start()}>
                Record
            </button>
            <button type="button" onClick={recorder.cancel}>
                Cancel
            </button>
            <span data-testid="state">{recorder.state}</span>
            <RecorderProblem state={recorder.state} />
        </div>
    );
};

const meta: Meta<typeof Harness> = {
    component: Harness,
    title: 'Hooks/useVoiceRecorder',
};

export default meta;
type Story = StoryObj<typeof Harness>;

const record = async (
    canvas: Parameters<NonNullable<Story['play']>>[0]['canvas'],
) => userEvent.click(canvas.getByRole('button', { name: 'Record' }));

/** The microphone held by another app: busy, not missing. */
export const MicrophoneBusy: Story = {
    beforeEach: () => mockMicrophone('NotReadableError'),
    play: async ({ canvas }) => {
        await record(canvas);
        await expect(await canvas.findByRole('alert')).toHaveTextContent(
            /^Your microphone can’t start: another app may be using it\./,
        );
        await expect(canvas.getByTestId('state')).toHaveTextContent('busy');
    },
};

/** The microphone refused: where to allow it. */
export const MicrophoneDenied: Story = {
    beforeEach: () => mockMicrophone('NotAllowedError'),
    play: async ({ canvas }) => {
        await record(canvas);
        await expect(await canvas.findByRole('alert')).toHaveTextContent(
            /^Your microphone is blocked\./,
        );
    },
};

/** No microphone at all. */
export const NoMicrophone: Story = {
    beforeEach: () => mockMicrophone('NotFoundError'),
    play: async ({ canvas }) => {
        await record(canvas);
        await expect(await canvas.findByRole('alert')).toHaveTextContent(
            'No microphone was found.',
        );
    },
};

/** A microphone that works: recording, nothing said. */
export const Records: Story = {
    beforeEach: () => mockMicrophone(null),
    play: async ({ canvas }) => {
        await record(canvas);
        await expect(await canvas.findByText('recording')).toBeInTheDocument();
        await expect(canvas.queryByRole('alert')).toBeNull();
        await userEvent.click(canvas.getByRole('button', { name: 'Cancel' }));
        await expect(await canvas.findByText('idle')).toBeInTheDocument();
    },
};
