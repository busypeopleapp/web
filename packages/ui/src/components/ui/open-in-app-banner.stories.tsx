import { OpenInAppBanner } from '@busypeople/ui/components/open-in-app-banner';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent } from 'storybook/test';

const meta: Meta<typeof OpenInAppBanner> = {
    args: { onAlways: fn(), onNotNow: fn(), onOpen: fn() },
    component: OpenInAppBanner,
    title: 'UI/OpenInAppBanner',
};

export default meta;
type Story = StoryObj<typeof OpenInAppBanner>;

/** On a computer: open once, always, or not now. */
export const Offer: Story = {
    play: async ({ args, canvas }) => {
        await expect(
            canvas.getByText('Open this page in the BusyPeople app?'),
        ).toBeInTheDocument();
        await userEvent.click(
            canvas.getByRole('button', { name: 'Open in the app' }),
        );
        await expect(args.onOpen).toHaveBeenCalledOnce();
        await userEvent.click(
            canvas.getByRole('button', { name: 'Always open in the app' }),
        );
        await expect(args.onAlways).toHaveBeenCalledOnce();
        await userEvent.click(canvas.getByRole('button', { name: 'Not now' }));
        await expect(args.onNotNow).toHaveBeenCalledOnce();
    },
};

/** On a phone: the same, its buttons wrapped under the question. */
export const OfferOnAPhone: Story = {
    decorators: [
        (Story) => (
            <div style={{ width: 360 }}>
                <Story />
            </div>
        ),
    ],
    play: async ({ canvas }) => {
        const question = canvas.getByText(
            'Open this page in the BusyPeople app?',
        );
        const open = canvas.getByRole('button', { name: 'Open in the app' });
        await expect(open.getBoundingClientRect().top).toBeGreaterThan(
            question.getBoundingClientRect().bottom - 1,
        );
    },
};

/**
 * "Always" chosen, on a phone's browser, which opens an app on a tap
 * only: the one button, so it stays one tap.
 */
export const AlwaysOnAPhone: Story = {
    args: { onAlways: undefined },
    decorators: OfferOnAPhone.decorators,
    play: async ({ args, canvas }) => {
        await expect(
            canvas.queryByRole('button', { name: 'Always open in the app' }),
        ).not.toBeInTheDocument();
        await userEvent.click(
            canvas.getByRole('button', { name: 'Open in the app' }),
        );
        await expect(args.onOpen).toHaveBeenCalledOnce();
        await userEvent.click(canvas.getByRole('button', { name: 'Not now' }));
        await expect(args.onNotNow).toHaveBeenCalledOnce();
    },
};
