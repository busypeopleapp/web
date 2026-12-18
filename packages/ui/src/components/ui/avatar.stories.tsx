import { Avatar } from '@busypeople/ui/components/avatar';
import { cn } from '@busypeople/ui/lib/utils';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';

const meta: Meta<typeof Avatar> = {
    args: { name: 'Ada Lovelace' },
    component: Avatar,
    tags: ['autodocs'],
    title: 'UI/Avatar',
};

export default meta;
type Story = StoryObj<typeof Avatar>;

/** The initials of the first and last words, labelled with the full name. */
export const Initials: Story = {
    play: async ({ canvas }) => {
        const avatar = canvas.getByRole('img', { name: 'Ada Lovelace' });
        await expect(avatar).toHaveTextContent('AL');
        await expect(avatar).toHaveAttribute('title', 'Ada Lovelace');
    },
};

/** A single word gives one letter; an email uses its local part. */
export const SingleWordAndEmail: Story = {
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('img', { name: 'ada' }),
        ).toHaveTextContent('A');
        await expect(
            canvas.getByRole('img', { name: 'grace.hopper@example.com' }),
        ).toHaveTextContent('GH');
    },
    render: () => (
        <div className={cn('flex', 'gap-2')}>
            <Avatar name="ada" />
            <Avatar name="grace.hopper@example.com" />
        </div>
    ),
};

/** The three sizes. */
export const Sizes: Story = {
    play: async ({ canvas }) => {
        await expect(canvas.getAllByRole('img')).toHaveLength(3);
    },
    render: () => (
        <div className={cn('flex', 'gap-2', 'items-center')}>
            <Avatar name="Ada Lovelace" size="sm" />
            <Avatar name="Grace Hopper" />
            <Avatar name="Alan Turing" size="lg" />
        </div>
    ),
};

/** A picture that fails to load falls back to the initials. */
export const BrokenPictureShowsInitials: Story = {
    args: { src: 'data:image/png;base64,broken' },
    play: async ({ canvas }) => {
        await expect(await canvas.findByText('AL')).toBeInTheDocument();
    },
};

/** A name without letters shows "?". */
export const NoInitials: Story = {
    args: { name: ' ' },
    play: async ({ canvasElement }) => {
        await expect(
            canvasElement.querySelector('[data-slot="avatar"]'),
        ).toHaveTextContent('?');
    },
};

/** The color follows the key (a user id), not the name: kept everywhere. */
export const ColorFromKey: Story = {
    play: async ({ canvasElement }) => {
        const [a, b] = canvasElement.querySelectorAll(
            '[data-slot="avatar-fallback"]',
        );
        await expect(a.className).toBe(b.className);
    },
    render: () => (
        <div className={cn('flex', 'gap-2')}>
            <Avatar colorKey="user-1" name="Ada Lovelace" />
            <Avatar colorKey="user-1" name="Augusta King" />
        </div>
    ),
};

/** The picture's color, behind the initials when it can't show. */
export const PictureColor: Story = {
    args: { name: 'Ada Lovelace', pictureColor: '#336699' },
    play: async ({ canvasElement }) => {
        const avatar = canvasElement.querySelector<HTMLElement>(
            '[data-slot="avatar"]',
        )!;
        await expect(avatar.style.backgroundColor).toBe('rgb(51, 102, 153)');
        await expect(
            canvasElement.querySelector('[data-slot="avatar-fallback"]'),
        ).toHaveClass('text-white');
    },
};
