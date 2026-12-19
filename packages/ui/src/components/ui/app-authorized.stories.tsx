import { AppAuthorized } from '@busypeople/ui/components/app-authorized';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';

const meta: Meta<typeof AppAuthorized> = {
    component: AppAuthorized,
    title: 'UI/AppAuthorized',
};

export default meta;
type Story = StoryObj<typeof AppAuthorized>;

/** The app has its code: the user can close the window and go back. */
export const Authorized: Story = {
    play: async ({ canvas }) => {
        await expect(
            canvas.getByText('You’re signed in to the app'),
        ).toBeInTheDocument();
        await expect(
            canvas.getByText('You can now close this window.'),
        ).toBeInTheDocument();
    },
};
