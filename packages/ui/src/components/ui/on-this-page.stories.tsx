import { OnThisPage } from '@busypeople/ui/components/on-this-page';
import { cn } from '@busypeople/ui/lib/utils';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor } from 'storybook/test';

const items = [
    { id: 'otp-appearance', label: 'Appearance' },
    { id: 'otp-region', label: 'Language and region' },
    { id: 'otp-emails', label: 'Notification emails' },
];

const meta: Meta<typeof OnThisPage> = {
    args: { items },
    component: OnThisPage,
    render: (args) => (
        <div className={cn('flex', 'gap-8', 'h-75', 'overflow-y-auto')}>
            <div className={cn('flex', 'flex-1', 'flex-col', 'gap-4')}>
                {items.map((item) => (
                    <section
                        className={cn('h-100', 'shrink-0')}
                        id={item.id}
                        key={item.id}
                    >
                        <h2>{item.label}</h2>
                    </section>
                ))}
            </div>
            <OnThisPage
                {...args}
                className={cn('h-fit', 'sticky', 'top-0', 'w-48')}
            />
        </div>
    ),
    title: 'UI/OnThisPage',
};

export default meta;
type Story = StoryObj<typeof OnThisPage>;

/** The first section is current; a click jumps to another and marks it. */
export const JumpsAndMarks: Story = {
    play: async ({ canvas, canvasElement }) => {
        const nav = canvas.getByRole('navigation', { name: 'On this page' });
        await expect(nav).toBeVisible();
        await expect(
            canvas.getByRole('link', { name: 'Appearance' }),
        ).toHaveAttribute('aria-current', 'location');

        await userEvent.click(
            canvas.getByRole('link', { name: 'Notification emails' }),
        );
        await waitFor(() =>
            expect(
                canvas.getByRole('link', { name: 'Notification emails' }),
            ).toHaveAttribute('aria-current', 'location'),
        );
        const target = canvasElement.querySelector('#otp-emails');
        await waitFor(() =>
            expect(target?.getBoundingClientRect().top).toBeLessThan(200),
        );
    },
};

/**
 * Opened on a section (`#otp-emails` in the address): it's scrolled to and
 * marked, without a click.
 */
export const OpensOnTheAddressSection: Story = {
    beforeEach: () => {
        const url = new URL(window.location.href);
        window.history.replaceState(
            null,
            '',
            `${url.pathname}${url.search}#otp-emails`,
        );
        return () => {
            window.history.replaceState(
                null,
                '',
                `${url.pathname}${url.search}`,
            );
        };
    },
    play: async ({ canvas, canvasElement }) => {
        const target = canvasElement.querySelector('#otp-emails');
        await waitFor(() =>
            expect(target?.getBoundingClientRect().top).toBeLessThan(200),
        );
        await expect(
            canvas.getByRole('link', { name: 'Notification emails' }),
        ).toHaveAttribute('aria-current', 'location');
    },
};
