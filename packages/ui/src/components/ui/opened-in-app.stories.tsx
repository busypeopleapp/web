import { OpenedInApp } from '@busypeople/ui/components/opened-in-app';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent } from 'storybook/test';

const meta: Meta<typeof OpenedInApp> = {
    args: { onContinue: fn(), onForget: fn() },
    component: OpenedInApp,
    title: 'UI/OpenedInApp',
};

export default meta;
type Story = StoryObj<typeof OpenedInApp>;

/** Handed to the app: back to the page here, or never offered again. */
export const Opened: Story = {
    play: async ({ args, canvas }) => {
        await expect(
            canvas.getByText('Opened in the BusyPeople app'),
        ).toBeInTheDocument();
        await userEvent.click(
            canvas.getByRole('button', { name: 'Continue in the browser' }),
        );
        await expect(args.onContinue).toHaveBeenCalledOnce();
        await userEvent.click(
            canvas.getByRole('button', { name: 'Don’t offer this again' }),
        );
        await expect(args.onForget).toHaveBeenCalledOnce();
    },
};
