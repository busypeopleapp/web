import useRateLimitMessage from '@busypeople/ui/hooks/i18n/use-rate-limit-message';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';

const refused = (retryAfter?: string) => ({
    response: {
        headers: retryAfter === undefined ? {} : { 'retry-after': retryAfter },
        status: 429,
    },
});

const Harness = () => {
    const message = useRateLimitMessage();
    return (
        <ul>
            <li data-testid="none">{message(refused())}</li>
            <li data-testid="second">{message(refused('1'))}</li>
            <li data-testid="seconds">{message(refused('30'))}</li>
            <li data-testid="minute">{message(refused('60'))}</li>
            <li data-testid="minutes">{message(refused('290'))}</li>
        </ul>
    );
};

const meta = {
    component: Harness,
    title: 'Hooks/useRateLimitMessage',
} satisfies Meta<typeof Harness>;

export default meta;

type Story = StoryObj<typeof meta>;

export const SaysWhenToTryAgain: Story = {
    play: async ({ canvas }) => {
        await expect(canvas.getByTestId('none')).toHaveTextContent(
            'Too many attempts. Wait a minute, then try again.',
        );
        await expect(canvas.getByTestId('second')).toHaveTextContent(
            'Too many attempts. Try again in 1 second.',
        );
        await expect(canvas.getByTestId('seconds')).toHaveTextContent(
            'Too many attempts. Try again in 30 seconds.',
        );
        await expect(canvas.getByTestId('minute')).toHaveTextContent(
            'Too many attempts. Try again in 1 minute.',
        );
        // Rounded up: never sooner than the server says.
        await expect(canvas.getByTestId('minutes')).toHaveTextContent(
            'Too many attempts. Try again in 5 minutes.',
        );
    },
};
