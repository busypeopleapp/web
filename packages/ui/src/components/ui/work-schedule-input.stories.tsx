import * as React from 'react';

import type { WorkSchedule } from '@busypeople/lib/work-hours/edit';
import { DEFAULT_WORK_HOURS } from '@busypeople/lib/work-hours/schedule';
import { WorkScheduleInput } from '@busypeople/ui/components/work-schedule-input';
import { weekSummary } from '@busypeople/ui/lib/work-hours';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fireEvent, fn, userEvent, within } from 'storybook/test';

interface IHarnessProps {
    disabled?: boolean;
    initial?: WorkSchedule;
    invalid?: boolean;
    onValue: (value: WorkSchedule) => void;
}

/** The editor, its hours on one line under it (as the settings list). */
function Harness({
    disabled,
    initial = DEFAULT_WORK_HOURS.schedule,
    invalid,
    onValue,
}: IHarnessProps) {
    const [value, setValue] = React.useState(initial);
    return (
        <div style={{ maxWidth: 480 }}>
            <WorkScheduleInput
                disabled={disabled}
                invalid={invalid}
                value={value}
                onChange={(next) => {
                    setValue(next);
                    onValue(next);
                }}
            />
            <output aria-label="Summary">
                {weekSummary(
                    { ...DEFAULT_WORK_HOURS, schedule: value },
                    'en-GB',
                )}
            </output>
        </div>
    );
}

const meta: Meta<typeof Harness> = {
    args: { onValue: fn() },
    component: Harness,
    title: 'UI/WorkScheduleInput',
};

export default meta;
type Story = StoryObj<typeof Harness>;

type Canvas = ReturnType<typeof within>;
const dayOf = (canvas: Canvas, name: string) =>
    within(canvas.getByRole('group', { name }));
const range = (start: string, end: string) => ({ end, start });

/** A day turned on gets hours; turned off, it isn't worked. */
export const TurnsDaysOnAndOff: Story = {
    play: async ({ args, canvas }) => {
        const saturday = dayOf(canvas, 'Saturday');
        await expect(saturday.getByText('Not worked')).toBeVisible();
        await userEvent.click(saturday.getByRole('switch'));
        await expect(saturday.getByLabelText('Start')).toHaveValue('8:00 AM');
        await userEvent.click(dayOf(canvas, 'Monday').getByRole('switch'));
        await expect(args.onValue).toHaveBeenLastCalledWith({
            ...DEFAULT_WORK_HOURS.schedule,
            monday: [],
            saturday: [range('08:00', '20:00')],
        });
    },
};

/** Midnight ends the day: `24:00` for the server, `00:00` in the field. */
export const ChangesHours: Story = {
    play: async ({ args, canvas }) => {
        const friday = dayOf(canvas, 'Friday');
        fireEvent.change(friday.getByLabelText('Start'), {
            target: { value: '09:30' },
        });
        fireEvent.change(friday.getByLabelText('End'), {
            target: { value: '00:00' },
        });
        fireEvent.focusOut(friday.getByLabelText('End'));
        await expect(friday.getByLabelText('End')).toHaveValue('12:00 AM');
        await expect(args.onValue).toHaveBeenLastCalledWith({
            ...DEFAULT_WORK_HOURS.schedule,
            friday: [range('09:30', '24:00')],
        });
    },
};

/** A break: a second range, removed with its button. */
export const SplitsADay: Story = {
    args: {
        initial: {
            ...DEFAULT_WORK_HOURS.schedule,
            monday: [range('08:00', '12:00')],
        },
    },
    play: async ({ args, canvas }) => {
        const monday = dayOf(canvas, 'Monday');
        await expect(
            monday.queryByRole('button', { name: 'Remove these hours' }),
        ).toBeNull();
        await userEvent.click(
            monday.getByRole('button', { name: 'Add hours' }),
        );
        await expect(args.onValue).toHaveBeenLastCalledWith(
            expect.objectContaining({
                monday: [range('08:00', '12:00'), range('13:00', '15:00')],
            }),
        );
        await userEvent.click(
            monday.getAllByRole('button', { name: 'Remove these hours' })[0],
        );
        await expect(args.onValue).toHaveBeenLastCalledWith(
            expect.objectContaining({ monday: [range('13:00', '15:00')] }),
        );
    },
};

/** A day's hours given to the other worked days, not to the days off. */
export const CopiesADay: Story = {
    args: {
        initial: {
            ...DEFAULT_WORK_HOURS.schedule,
            monday: [range('09:00', '18:00')],
        },
    },
    play: async ({ canvas }) => {
        await userEvent.click(
            dayOf(canvas, 'Monday').getByRole('button', {
                name: 'Copy to the other worked days',
            }),
        );
        await expect(
            dayOf(canvas, 'Friday').getByLabelText('Start'),
        ).toHaveValue('9:00 AM');
        await expect(
            dayOf(canvas, 'Sunday').getByText('Not worked'),
        ).toBeVisible();
    },
};

/** On one line: the days in a row with the same hours together. */
export const Summarizes: Story = {
    args: {
        initial: {
            ...DEFAULT_WORK_HOURS.schedule,
            saturday: [range('09:00', '12:00'), range('14:00', '24:00')],
            wednesday: [],
        },
    },
    play: async ({ canvas }) => {
        const summary = canvas.getByLabelText('Summary');
        await expect(summary).toHaveTextContent(
            'Mon – Tue 08:00 – 20:00 · Thu – Fri 08:00 – 20:00 · Sat 09:00 – 12:00, 14:00 – 00:00',
        );
        for (const day of ['Monday', 'Tuesday', 'Thursday', 'Friday']) {
            await userEvent.click(dayOf(canvas, day).getByRole('switch'));
        }
        await userEvent.click(dayOf(canvas, 'Saturday').getByRole('switch'));
        await expect(summary).toBeEmptyDOMElement();
    },
};

/** Refused: only the ranges at fault are marked. */
export const MarksFaultyRanges: Story = {
    args: {
        initial: {
            ...DEFAULT_WORK_HOURS.schedule,
            monday: [range('08:00', '12:00'), range('11:00', '15:00')],
        },
        invalid: true,
    },
    play: async ({ canvas }) => {
        const [first, second] = dayOf(canvas, 'Monday').getAllByLabelText(
            'Start',
        );
        await expect(first).not.toHaveAttribute('aria-invalid');
        await expect(second).toHaveAttribute('aria-invalid', 'true');
    },
};

/** Read only: shown, without the buttons. */
export const Disabled: Story = {
    args: { disabled: true },
    play: async ({ canvas }) => {
        await expect(canvas.queryByRole('button')).toBeNull();
        await expect(
            dayOf(canvas, 'Monday').getByLabelText('Start'),
        ).toBeDisabled();
        await expect(
            dayOf(canvas, 'Monday').getByRole('switch'),
        ).toBeDisabled();
    },
};
