import * as React from 'react';

import type { IEmoji } from '@busypeople/lib/emoji/catalog';
import { EmojiText } from '@busypeople/ui/components/emoji';
import EmojiContext from '@busypeople/ui/hooks/emoji/context';
import emojiDefault from '@busypeople/ui/hooks/emoji/default';
import { cn } from '@busypeople/ui/lib/utils';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';

/** A custom emoji drawn from a URL (a file needs the API). */
const PARROT: IEmoji = {
    group: 'custom',
    id: 'custom:party_parrot',
    label: 'party_parrot',
    order: 0,
    shortcodes: ['party_parrot'],
    tags: [],
    url:
        'data:image/svg+xml,' +
        encodeURIComponent(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><rect width="8" height="8" fill="green"/></svg>',
        ),
};

const meta: Meta<typeof EmojiText> = {
    component: EmojiText,
    decorators: [
        (Story) => (
            <EmojiContext.Provider
                value={{ ...emojiDefault, custom: [PARROT] }}
            >
                <p className={cn('text-sm')}>
                    <Story />
                </p>
            </EmojiContext.Provider>
        ),
    ],
    title: 'UI/EmojiText',
};

export default meta;
type Story = StoryObj<typeof EmojiText>;

/**
 * A custom emoji as an image at the text's height, its `:shortcode:` the
 * alt text and tooltip; a standard one as its character; unknown ones and
 * those in code as typed.
 */
export const DrawsShortcodes: Story = {
    args: {
        text: 'Hi :party_parrot: and :tada:, not :nope: nor `:party_parrot:`',
    },
    play: async ({ canvas, canvasElement }) => {
        const image = await canvas.findByRole('img', {
            name: ':party_parrot:',
        });
        await expect(image).toHaveAttribute('title', ':party_parrot:');
        await waitFor(() => expect(canvasElement.textContent).toContain('🎉'));
        await expect(canvasElement.textContent).toContain(':nope:');
        // In code: text.
        await expect(canvasElement.textContent).toContain('`:party_parrot:`');
        await expect(
            canvas.getAllByRole('img', { name: ':party_parrot:' }),
        ).toHaveLength(1);
    },
};

/**
 * Only the workspace's custom emoji (rich text written as text, its
 * standard emoji already characters): `:tada:` stays as typed.
 */
export const CustomOnly: Story = {
    args: {
        customOnly: true,
        text: 'Shipped :party_parrot: :tada:',
    },
    play: async ({ canvas, canvasElement }) => {
        await canvas.findByRole('img', { name: ':party_parrot:' });
        await new Promise((resolve) => setTimeout(resolve, 200));
        await expect(canvasElement.textContent).toContain(':tada:');
        await expect(canvasElement.textContent).not.toContain('🎉');
    },
};
