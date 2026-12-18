import * as React from 'react';

import { DateTime } from '@busypeople/lib/time/types';
import { DateTimePicker } from '@busypeople/ui/components/date-time-picker';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fireEvent, userEvent, within } from 'storybook/test';

const meta: Meta<typeof DateTimePicker> = {
    component: DateTimePicker,
    tags: ['autodocs'],
    title: 'UI/DateTimePicker',
};

export default meta;
type Story = StoryObj<typeof DateTimePicker>;

/** A day keeps the time (noon by default); the time changes in place. */
export const PickDayAndTime: Story = {
    play: async ({ canvas, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.click(canvas.getByRole('button', { name: /2026/ }));
        await userEvent.click(
            await body.findByRole('button', { name: /June 15/ }),
        );
        await expect(canvas.getByTestId('value')).toHaveTextContent(
            '2026-06-15T12:00',
        );
        const time = body.getByLabelText('Time');
        // A time field sends whole times.
        fireEvent.change(time, { target: { value: '09:30' } });
        await expect(canvas.getByTestId('value')).toHaveTextContent(
            '2026-06-15T09:30',
        );
        await userEvent.click(body.getByRole('button', { name: 'Done' }));
    },
    render: () => {
        const [value, setValue] = React.useState<DateTime | undefined>(
            DateTime.fromISO('2026-06-10T12:00:00'),
        );
        return (
            <>
                <DateTimePicker value={value} onChange={setValue} />
                <output data-testid="value">
                    {value?.toFormat("yyyy-MM-dd'T'HH:mm") ?? 'none'}
                </output>
            </>
        );
    },
};
