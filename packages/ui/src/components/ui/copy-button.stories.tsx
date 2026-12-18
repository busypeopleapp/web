import { CopyButton } from '@busypeople/ui/components/copy-button';
import { CopyField } from '@busypeople/ui/components/copy-field';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor } from 'storybook/test';

/** The clipboard, stubbed: what was written, in order. */
const writeText = fn(() => Promise.resolve());

const meta: Meta<typeof CopyButton> = {
    args: { value: 'webcal://example.com/feed' },
    beforeEach: () => {
        writeText.mockClear();
        const clipboard = Object.getOwnPropertyDescriptor(
            Navigator.prototype,
            'clipboard',
        );
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: { writeText },
        });
        return () => {
            // Back to the browser's own.
            delete (navigator as { clipboard?: unknown }).clipboard;
            if (clipboard) {
                Object.defineProperty(Navigator.prototype, 'clipboard', {
                    ...clipboard,
                });
            }
        };
    },
    component: CopyButton,
    title: 'UI/CopyButton',
};

export default meta;
type Story = StoryObj<typeof CopyButton>;

/** Copies its value, says so for a moment, then reads "Copy" again. */
export const Copies: Story = {
    play: async ({ canvas }) => {
        const button = canvas.getByRole('button', { name: 'Copy' });
        await userEvent.click(button);
        await expect(writeText).toHaveBeenCalledWith(
            'webcal://example.com/feed',
        );
        await expect(
            await canvas.findByRole('button', { name: 'Copied' }),
        ).toHaveAttribute('data-copied', 'true');
        await waitFor(
            () =>
                expect(
                    canvas.getByRole('button', { name: 'Copy' }),
                ).toBeInTheDocument(),
            { timeout: 3000 },
        );
    },
};

/** The icon alone: its label names it, and says when it's copied. */
export const IconOnly: Story = {
    args: { iconOnly: true, label: 'Copy the code', variant: 'ghost' },
    play: async ({ canvas }) => {
        const button = canvas.getByRole('button', { name: 'Copy the code' });
        await expect(button).not.toHaveTextContent('Copy');
        await userEvent.click(button);
        await expect(
            await canvas.findByRole('button', { name: 'Copied' }),
        ).toBeInTheDocument();
    },
};

/** A field: read-only, selected on focus, copied by its button. */
export const Field: Story = {
    play: async ({ canvas }) => {
        const field = canvas.getByRole('textbox', { name: 'Password' });
        await expect(field).toHaveAttribute('readonly');
        await userEvent.click(field);
        const input = field as HTMLInputElement;
        await expect(
            (input.selectionEnd ?? 0) - (input.selectionStart ?? 0),
        ).toBe('s3cr3t-app-password'.length);
        await userEvent.click(canvas.getByRole('button', { name: 'Copy' }));
        await expect(writeText).toHaveBeenCalledWith('s3cr3t-app-password');
    },
    render: () => <CopyField label="Password" value="s3cr3t-app-password" />,
};
