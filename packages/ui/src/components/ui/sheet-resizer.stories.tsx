import { useState } from 'react';

import { Button } from '@busypeople/ui/components/button';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
} from '@busypeople/ui/components/sheet';
import { SheetResizer } from '@busypeople/ui/components/sheet-resizer';
import useSheetWidth from '@busypeople/ui/hooks/sheet/use-width';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

const KEY = 'busypeople-story-sheet-width';

/** A panel opened by a button, its left edge resizing it. */
const Harness = () => {
    const [open, setOpen] = useState(false);
    const sheet = useSheetWidth({ defaultWidth: 512, open, storageKey: KEY });
    return (
        <>
            <Button onClick={() => setOpen(true)}>Open</Button>
            <Sheet open={open} onOpenChange={setOpen}>
                <SheetContent
                    style={{ maxWidth: 'none', width: sheet.cssWidth }}
                >
                    <SheetHeader>
                        <SheetTitle>Task</SheetTitle>
                        <SheetDescription>A task.</SheetDescription>
                    </SheetHeader>
                    <SheetResizer sheet={sheet} />
                </SheetContent>
            </Sheet>
        </>
    );
};

const meta: Meta<typeof Harness> = {
    beforeEach: () => {
        localStorage.removeItem(KEY);
        return () => localStorage.removeItem(KEY);
    },
    component: Harness,
    title: 'UI/SheetResizer',
};

export default meta;
type Story = StoryObj<typeof Harness>;

const open = async (canvasElement: HTMLElement) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(body.getByRole('button', { name: 'Open' }));
    const panel = await body.findByRole('dialog');
    return {
        handle: within(panel).getByRole('separator', { hidden: true }),
        panel,
        width: () => panel.offsetWidth,
    };
};

const drag = (handle: HTMLElement, from: number, to: number) =>
    userEvent.pointer([
        {
            coords: { clientX: from, clientY: 200 },
            keys: '[MouseLeft>]',
            target: handle,
        },
        { coords: { clientX: to, clientY: 200 }, target: handle },
        { keys: '[/MouseLeft]', target: handle },
    ]);

const initial = () => Math.round(Math.min(window.innerWidth * 0.75, 512));

/**
 * Dragged within its bounds and kept for the next opening; a double click
 * puts the default back.
 */
export const Resizes: Story = {
    play: async ({ canvasElement }) => {
        const right = window.innerWidth;
        const { handle, width } = await open(canvasElement);
        await expect(width()).toBe(initial());

        await drag(handle, right - initial(), right - 420);
        await expect(width()).toBe(420);
        await expect(localStorage.getItem(KEY)).toBe('420');

        // No narrower than its bound.
        await drag(handle, right - 420, right - 10);
        await expect(width()).toBe(384);

        // Keys: 16 pixels a press.
        handle.focus();
        await userEvent.keyboard('{ArrowLeft}');
        await expect(localStorage.getItem(KEY)).toBe('400');

        // Closed, then opened again.
        await userEvent.keyboard('{Escape}');
        await waitFor(() =>
            expect(
                within(canvasElement.ownerDocument.body).queryByRole('dialog'),
            ).not.toBeInTheDocument(),
        );
        const again = await open(canvasElement);
        await expect(again.width()).toBe(400);

        await userEvent.dblClick(again.handle);
        await expect(again.width()).toBe(initial());
        await expect(localStorage.getItem(KEY)).toBeNull();
    },
};

/** A kept width too large for the screen: the default, and forgotten. */
export const TooLarge: Story = {
    play: async ({ canvasElement }) => {
        localStorage.setItem(KEY, String(window.innerWidth + 200));
        const { width } = await open(canvasElement);
        await expect(width()).toBe(initial());
        await expect(localStorage.getItem(KEY)).toBeNull();
    },
};
