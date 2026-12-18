import * as React from 'react';

import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
} from '@busypeople/ui/components/sheet';
import useReturnFocus from '@busypeople/ui/hooks/use-return-focus';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor } from 'storybook/test';

/** A box that opens a panel on Enter, as a `/` command does. */
function Harness() {
    const [open, setOpen] = React.useState(false);
    useReturnFocus(open);
    return (
        <>
            <input
                aria-label="Message"
                onKeyDown={(e) => {
                    if (e.key === 'Enter') setOpen(true);
                }}
            />
            <Sheet open={open} onOpenChange={setOpen}>
                <SheetContent>
                    <SheetHeader>
                        <SheetTitle>Pinned messages</SheetTitle>
                        <SheetDescription>None</SheetDescription>
                    </SheetHeader>
                </SheetContent>
            </Sheet>
        </>
    );
}

const meta: Meta<typeof Harness> = {
    component: Harness,
    title: 'Hooks/useReturnFocus',
};
export default meta;
type Story = StoryObj<typeof meta>;

/** Opened from the box, closed with Escape: the focus is back in the box. */
export const BackToTheBox: Story = {
    play: async ({ canvas }) => {
        const box = canvas.getByRole('textbox', { name: 'Message' });
        await userEvent.click(box);
        // Pressed again until the panel is there: on a loaded CI runner,
        // the first Enter was once lost.
        await waitFor(async () => {
            const panel = { name: 'Pinned messages' };
            if (!screen.queryByRole('dialog', panel)) {
                box.focus();
                await userEvent.keyboard('{Enter}');
            }
            await expect(screen.getByRole('dialog', panel)).toBeVisible();
        });
        await userEvent.keyboard('{Escape}');
        await waitFor(() => expect(box).toHaveFocus());
    },
};
