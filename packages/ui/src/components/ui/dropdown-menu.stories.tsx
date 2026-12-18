import { Button } from '@busypeople/ui/components/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@busypeople/ui/components/dropdown-menu';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { Pencil, Trash2 } from 'lucide-react';
import { expect, fn, screen, userEvent, within } from 'storybook/test';

const onRename = fn();

const meta: Meta = {
    render: () => (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="outline">Actions</Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
                <DropdownMenuItem onSelect={onRename}>
                    <Pencil />
                    Rename
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem destructive>
                    <Trash2 />
                    Move to trash
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    ),
    title: 'UI/DropdownMenu',
};

export default meta;
type Story = StoryObj;

/** Opens on its button; an item runs its action and closes the menu. */
export const Default: Story = {
    play: async ({ canvas }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'Actions' }));
        const menu = await screen.findByRole('menu');
        await expect(
            within(menu).getByRole('menuitem', { name: 'Move to trash' }),
        ).toHaveAttribute('data-slot', 'dropdown-menu-item');
        await userEvent.click(
            within(menu).getByRole('menuitem', { name: 'Rename' }),
        );
        await expect(onRename).toHaveBeenCalledOnce();
        await expect(screen.queryByRole('menu')).toBeNull();
    },
};
