import { MarkdownView } from '@busypeople/ui/components/markdown-view';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent } from 'storybook/test';

/** The clipboard, stubbed: what was written. */
const writeText = fn(() => Promise.resolve());

const meta: Meta<typeof MarkdownView> = {
    args: { markdown: '# Plan\n\nShip **now**' },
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
            delete (navigator as { clipboard?: unknown }).clipboard;
            if (clipboard) {
                Object.defineProperty(Navigator.prototype, 'clipboard', {
                    ...clipboard,
                });
            }
        };
    },
    component: MarkdownView,
    title: 'UI/MarkdownView',
};

export default meta;
type Story = StoryObj<typeof MarkdownView>;

/** Highlighted; Copy puts the Markdown on the clipboard. */
export const ShowsAndCopies: Story = {
    play: async ({ canvas, canvasElement }) => {
        await expect(canvasElement.querySelector('pre')).toHaveTextContent(
            '# Plan Ship **now**',
        );
        // The heading gets its own class.
        await expect(
            canvasElement.querySelector('.hljs-section'),
        ).toHaveTextContent('# Plan');

        await userEvent.click(canvas.getByRole('button', { name: 'Copy' }));
        await expect(writeText).toHaveBeenCalledWith('# Plan\n\nShip **now**');
    },
};

/** Nothing written: said so, nothing to copy. */
export const Empty: Story = {
    args: { markdown: '' },
    play: async ({ canvas }) => {
        await canvas.findByText('Nothing written yet.');
        await expect(canvas.queryByRole('button', { name: 'Copy' })).toBeNull();
    },
};
