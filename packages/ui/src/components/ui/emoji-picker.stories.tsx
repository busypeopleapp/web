import type { IEmoji } from '@busypeople/lib/emoji/catalog';
import { Button } from '@busypeople/ui/components/button';
import { EmojiPicker } from '@busypeople/ui/components/emoji-picker';
import EmojiContext from '@busypeople/ui/hooks/emoji/context';
import emojiDefault from '@busypeople/ui/hooks/emoji/default';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

const parrot: IEmoji = {
    group: 'custom',
    id: 'custom:parrot',
    label: 'party parrot',
    order: 0,
    shortcodes: ['parrot'],
    tags: [],
    url: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=',
};

const meta: Meta<typeof EmojiPicker> = {
    args: {
        children: <Button>Emoji</Button>,
        onPick: fn(),
        side: 'bottom',
    },
    component: EmojiPicker,
    title: 'UI/EmojiPicker',
};

export default meta;
type Story = StoryObj<typeof EmojiPicker>;

/** Every emoji by category; a search by name or shortcode; Enter picks. */
export const SearchAndPick: Story = {
    play: async ({ args, canvas, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.click(canvas.getByRole('button', { name: 'Emoji' }));
        // Loaded on first use, by category.
        await expect(
            await body.findByText('Smileys & emotion', {}, { timeout: 5000 }),
        ).toBeInTheDocument();
        await userEvent.type(
            body.getByRole('textbox', { name: 'Search emoji' }),
            ':tada',
        );
        await expect(
            await body.findByRole('button', { name: 'party popper' }),
        ).toBeInTheDocument();
        await userEvent.keyboard('{Enter}');
        await expect(args.onPick).toHaveBeenCalledWith(
            expect.objectContaining({ native: '🎉' }),
        );
        await waitFor(() =>
            expect(
                body.queryByRole('textbox', { name: 'Search emoji' }),
            ).toBeNull(),
        );
    },
};

const manage = fn();

/** The workspace's custom emoji, with a way to their page. */
const withCustom = (Story: React.ComponentType) => (
    <EmojiContext.Provider
        value={{ ...emojiDefault, custom: [parrot], manage }}
    >
        <Story />
    </EmojiContext.Provider>
);

/**
 * Where they can be used (`custom`), the workspace's custom emoji come
 * last, are found too, and lead to their page.
 */
export const CustomEmoji: Story = {
    args: { custom: true },
    decorators: [withCustom],
    play: async ({ args, canvas, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.click(canvas.getByRole('button', { name: 'Emoji' }));
        await expect(
            await body.findByText('Custom', {}, { timeout: 5000 }),
        ).toBeInTheDocument();
        await userEvent.type(
            body.getByRole('textbox', { name: 'Search emoji' }),
            'parrot',
        );
        await userEvent.click(
            await body.findByRole('button', { name: 'party parrot' }),
        );
        await expect(args.onPick).toHaveBeenCalledWith(parrot);
        // Their page, from their section.
        await userEvent.click(canvas.getByRole('button', { name: 'Emoji' }));
        await userEvent.click(
            await body.findByRole('button', { name: 'Manage' }),
        );
        await expect(manage).toHaveBeenCalledOnce();
    },
};

/** Elsewhere (a private chat's reactions): standard emoji only. */
export const StandardOnly: Story = {
    decorators: [withCustom],
    play: async ({ canvas, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.click(canvas.getByRole('button', { name: 'Emoji' }));
        await expect(
            await body.findByText('Smileys & emotion', {}, { timeout: 5000 }),
        ).toBeInTheDocument();
        await expect(body.queryByText('Custom')).toBeNull();
        await userEvent.type(
            body.getByRole('textbox', { name: 'Search emoji' }),
            'parrot',
        );
        // The standard parrot, not the workspace's.
        await expect(
            await body.findByRole('button', { name: 'parrot' }),
        ).toBeInTheDocument();
        await expect(
            body.queryByRole('button', { name: 'party parrot' }),
        ).toBeNull();
    },
};
