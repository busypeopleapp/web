import type { ComponentType } from 'react';

import { Button } from '@busypeople/ui/components/button';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetTitle,
} from '@busypeople/ui/components/sheet';
import { Toaster } from '@busypeople/ui/components/sonner';
import { ThemeContext } from '@busypeople/ui/hooks/theme/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { toast } from 'sonner';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

const withTheme = (Story: ComponentType) => (
    <ThemeContext.Provider
        value={{ setTheme: () => undefined, theme: 'light' }}
    >
        <Story />
    </ThemeContext.Provider>
);

const meta: Meta<typeof Toaster> = {
    component: Toaster,
    decorators: [withTheme],
    render: (args) => (
        <>
            <Toaster {...args} />
            <Button onClick={() => toast.success('Saved.')}>Save</Button>
            <Button onClick={() => toast.error('Failed.')}>Fail</Button>
        </>
    ),
    title: 'UI/Toaster',
};

export default meta;
type Story = StoryObj<typeof Toaster>;

/** A success toast, then an error one. */
export const SuccessAndError: Story = {
    play: async ({ canvas, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.click(canvas.getByRole('button', { name: 'Save' }));
        // Faded in.
        await waitFor(() => expect(body.getByText('Saved.')).toBeVisible());
        await userEvent.click(canvas.getByRole('button', { name: 'Fail' }));
        await waitFor(() => expect(body.getByText('Failed.')).toBeVisible());
    },
};

const onUndo = fn();

/** A toast's button, clicked while a modal panel is open: both work. */
export const OverPanel: Story = {
    play: async ({ canvasElement }) => {
        onUndo.mockClear();
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.click(
            await body.findByRole('button', { name: 'Complete' }),
        );
        // The panel hides the rest of the page from assistive tech.
        const undo = await body.findByRole('button', {
            hidden: true,
            name: 'Undo',
        });
        await userEvent.click(undo);
        await expect(onUndo).toHaveBeenCalledOnce();
        await expect(body.getByRole('dialog')).toBeVisible();
    },
    render: (args) => (
        <>
            <Toaster {...args} />
            <Sheet defaultOpen>
                <SheetContent
                    onInteractOutside={(e) => {
                        const target = e.target as HTMLElement | null;
                        if (target?.closest('[data-sonner-toaster]')) {
                            e.preventDefault();
                        }
                    }}
                >
                    <SheetTitle>Task</SheetTitle>
                    <SheetDescription>A task.</SheetDescription>
                    <Button
                        onClick={() =>
                            toast('Completed.', {
                                action: { label: 'Undo', onClick: onUndo },
                            })
                        }
                    >
                        Complete
                    </Button>
                </SheetContent>
            </Sheet>
        </>
    ),
};
