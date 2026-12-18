import {
    ChatVoiceRecorder,
    ChatVoiceReview,
    RecorderProblem,
} from '@busypeople/ui/components/chat-voice-recorder';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor } from 'storybook/test';

const meta: Meta<typeof ChatVoiceRecorder> = {
    args: {
        elapsedMs: 65_000,
        levels: Array.from({ length: 80 }, (_, i) => (i % 10) / 10),
        onCancel: fn(),
        onStop: fn(),
    },
    component: ChatVoiceRecorder,
    title: 'UI/ChatVoiceRecorder',
};

export default meta;
type Story = StoryObj<typeof ChatVoiceRecorder>;

/** Recording: the time out of 15 minutes, Stop to listen, or throw away. */
export const Recording: Story = {
    play: async ({ args, canvas, canvasElement }) => {
        await expect(canvas.getByText('1:05')).toBeVisible();
        await expect(canvas.getByText('/ 15:00')).toBeVisible();
        // The latest samples only.
        await expect(
            canvasElement.querySelectorAll('[data-slot="waveform"] span'),
        ).toHaveLength(60);
        await userEvent.click(
            canvas.getByRole('button', { name: 'Stop recording' }),
        );
        await expect(args.onStop).toHaveBeenCalled();
        await userEvent.click(
            canvas.getByRole('button', { name: 'Throw away the recording' }),
        );
        await expect(args.onCancel).toHaveBeenCalled();
    },
};

const review = {
    onDiscard: fn(),
    onRecordAgain: fn(),
    onSend: fn(() => Promise.resolve()),
};

/** Stopped: listened to, then thrown away, recorded again or sent. */
export const Review: Story = {
    play: async ({ canvas }) => {
        await expect(canvas.getByText('0:12')).toBeVisible();
        await waitFor(() =>
            expect(
                canvas.getByRole('button', { name: 'Listen' }),
            ).toBeEnabled(),
        );
        await userEvent.click(
            canvas.getByRole('button', { name: 'Record again' }),
        );
        await expect(review.onRecordAgain).toHaveBeenCalled();
        await userEvent.click(
            canvas.getByRole('button', { name: 'Throw away the recording' }),
        );
        await expect(review.onDiscard).toHaveBeenCalled();
        await userEvent.click(
            canvas.getByRole('button', { name: 'Send the voice message' }),
        );
        await expect(review.onSend).toHaveBeenCalled();
    },
    render: () => (
        <ChatVoiceReview
            recording={{
                blob: new Blob(['audio'], { type: 'audio/webm' }),
                durationMs: 12_000,
                mimeType: 'audio/webm',
                waveform: Array.from({ length: 120 }, (_, i) => (i * 13) % 256),
            }}
            {...review}
        />
    ),
};

/** The microphone refused: where to allow it. */
export const Denied: Story = {
    play: async ({ canvas }) => {
        await expect(canvas.getByRole('alert')).toHaveTextContent(
            'Your microphone is blocked. Allow it in your browser’s site settings, and in your system’s privacy settings.',
        );
    },
    render: () => <RecorderProblem state="denied" />,
};

/** The microphone held by another app: what to do. */
export const Busy: Story = {
    play: async ({ canvas }) => {
        await expect(canvas.getByRole('alert')).toHaveTextContent(
            'Your microphone can’t start: another app may be using it.',
        );
    },
    render: () => <RecorderProblem state="busy" />,
};

/** No microphone at all. */
export const Missing: Story = {
    play: async ({ canvas }) => {
        await expect(canvas.getByRole('alert')).toHaveTextContent(
            'No microphone was found.',
        );
    },
    render: () => <RecorderProblem state="missing" />,
};
