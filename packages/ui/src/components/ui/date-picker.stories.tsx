import { useState } from 'react';

import { DateTime } from '@busypeople/lib/time/types';
import en_US from '@busypeople/locales/en_US';
import locales from '@busypeople/locales/list';
import { ILocale } from '@busypeople/locales/types/locale';
import { DatePicker } from '@busypeople/ui/components/date-picker';
import { cn } from '@busypeople/ui/lib/utils';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';

const LocaleSelect = ({
    onChange,
    value,
}: {
    onChange: (locale: ILocale) => void;
    value: ILocale;
}) => (
    <select
        className={cn(
            'border',
            'border-input',
            'h-9',
            'px-3',
            'py-1',
            'rounded-md',
            'text-sm',
        )}
        data-testid="locale-select"
        value={value.code}
        onChange={(e) => {
            const locale = locales.find((l) => l.code === e.target.value);
            if (locale) onChange(locale);
        }}
    >
        {locales.map((l) => (
            <option key={l.code} value={l.code}>
                {l.flag} {l.name}
            </option>
        ))}
    </select>
);

const meta: Meta<typeof DatePicker> = {
    component: DatePicker,
    tags: ['autodocs'],
    title: 'UI/DatePicker',
};

export default meta;
type Story = StoryObj<typeof DatePicker>;

const DefaultHarness = () => {
    const [locale, setLocale] = useState<ILocale>(en_US);
    const [date, setDate] = useState<DateTime | undefined>(
        DateTime.local(2026, 3, 15),
    );

    return (
        <div className={cn('flex', 'flex-col', 'gap-2', 'w-80')}>
            <LocaleSelect value={locale} onChange={setLocale} />
            <DatePicker
                dateFnsLocale={locale.dateFnsLocale}
                value={date}
                onChange={setDate}
            />
            {date && (
                <p
                    className={cn('text-muted-foreground', 'text-sm')}
                    data-testid="iso"
                >
                    ISO: {date.toISODate()}
                </p>
            )}
        </div>
    );
};

export const Default: Story = {
    play: async function ({ canvas }) {
        const trigger = canvas.getByRole('button');

        await expect(trigger).toBeInTheDocument();
        await expect(trigger).toHaveAttribute('data-slot', 'date-picker');
        await expect(canvas.getByTestId('locale-select')).toBeInTheDocument();
        await expect(canvas.getByTestId('iso')).toBeInTheDocument();
    },
    render: () => <DefaultHarness />,
};

export const Empty: Story = {
    play: async function ({ canvas }) {
        const trigger = canvas.getByRole('button');

        await expect(trigger).toHaveTextContent('Pick a date');
    },
};

export const Disabled: Story = {
    args: { disabled: true, placeholder: 'Cannot pick' },
    play: async function ({ canvas }) {
        const trigger = canvas.getByRole('button');

        await expect(trigger).toBeDisabled();
    },
};

export const DisabledDays: Story = {
    args: {
        // Mondays only, like a sprint begin date.
        disabledDays: { dayOfWeek: [0, 2, 3, 4, 5, 6] },
        value: DateTime.local(2026, 3, 16),
    },
    play: async function ({ canvas, canvasElement }) {
        await userEvent.click(canvas.getByRole('button'));
        const body = within(canvasElement.ownerDocument.body);
        // Opens on the selected month.
        await expect(await body.findByText('March 2026')).toBeInTheDocument();
        await expect(body.getByText('17').closest('button')).toBeDisabled();
        await expect(body.getByText('23').closest('button')).not.toBeDisabled();
    },
};
