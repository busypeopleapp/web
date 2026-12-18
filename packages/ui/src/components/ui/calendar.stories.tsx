import { useState } from 'react';

import en_US from '@busypeople/locales/en_US';
import fr_FR from '@busypeople/locales/fr_FR';
import locales from '@busypeople/locales/list';
import { ILocale } from '@busypeople/locales/types/locale';
import { Calendar } from '@busypeople/ui/components/calendar';
import I18NContext from '@busypeople/ui/hooks/i18n/context';
import defaultI18N from '@busypeople/ui/hooks/i18n/default';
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

const meta: Meta<typeof Calendar> = {
    component: Calendar,
    tags: ['autodocs'],
    title: 'UI/Calendar',
};

export default meta;
type Story = StoryObj<typeof Calendar>;

export const Default: Story = {
    args: {
        defaultMonth: new Date(2026, 2),
        mode: 'single',
    },
    play: async function ({ canvasElement }) {
        const body = within(canvasElement.ownerDocument.body);

        // Month caption is visible
        await expect(body.getByText('March 2026')).toBeInTheDocument();

        // Navigation buttons exist
        const prevBtn = body.getByRole('button', {
            name: /previous/i,
        });
        const nextBtn = body.getByRole('button', { name: /next/i });

        await expect(prevBtn).toBeInTheDocument();
        await expect(nextBtn).toBeInTheDocument();

        // Click a day
        await userEvent.click(body.getByText('15'));

        // Navigate to next month
        await userEvent.click(nextBtn);
        await expect(body.getByText('April 2026')).toBeInTheDocument();
    },
};

export const WithSelectedDate: Story = {
    args: {
        defaultMonth: new Date(2026, 2),
        mode: 'single',
        selected: new Date(2026, 2, 15),
    },
    play: async function ({ canvasElement }) {
        const body = within(canvasElement.ownerDocument.body);
        const day15 = body.getByText('15');

        await expect(day15.closest('td')).toHaveAttribute(
            'aria-selected',
            'true',
        );
    },
};

export const TodayHighlighted: Story = {
    args: {
        mode: 'single',
    },
    play: async function ({ canvasElement }) {
        const body = within(canvasElement.ownerDocument.body);
        // Named "Today, …": its number alone may repeat (the 1st, shown
        // again among the next month's days).
        const todayEl = body.getByRole('button', { name: /^Today\b/ });

        await expect(todayEl).toHaveTextContent(
            new Date().getDate().toString(),
        );
    },
};

const LocaleHarness = () => {
    const [locale, setLocale] = useState<ILocale>(en_US);
    const [selected, setSelected] = useState<Date | undefined>(
        new Date(2026, 2, 15),
    );

    return (
        <div className={cn('flex', 'flex-col', 'gap-2')}>
            <LocaleSelect value={locale} onChange={setLocale} />
            <Calendar
                defaultMonth={new Date(2026, 2)}
                locale={locale.dateFnsLocale}
                mode="single"
                selected={selected}
                onSelect={setSelected}
            />
            {selected && (
                <p
                    className={cn('text-muted-foreground', 'text-sm')}
                    data-testid="selected"
                >
                    {`${selected.getFullYear()}-${String(selected.getMonth() + 1).padStart(2, '0')}-${String(selected.getDate()).padStart(2, '0')}`}
                </p>
            )}
        </div>
    );
};

export const WithLocale: Story = {
    play: async function ({ canvasElement }) {
        const body = within(canvasElement.ownerDocument.body);

        await expect(body.getByTestId('locale-select')).toBeInTheDocument();
        await expect(body.getByTestId('selected')).toHaveTextContent(
            '2026-03-15',
        );
    },
    render: () => <LocaleHarness />,
};

/** Without a `locale`, the calendar uses the I18N provider's. */
export const FollowsI18NLocale: Story = {
    play: async function ({ canvasElement }) {
        await expect(canvasElement).toHaveTextContent(/mars/);
        await expect(canvasElement).not.toHaveTextContent(/March/);
    },
    render: () => (
        <I18NContext.Provider value={{ ...defaultI18N, locale: fr_FR }}>
            <Calendar defaultMonth={new Date(2026, 2)} mode="single" />
        </I18NContext.Provider>
    ),
};

export const Disabled: Story = {
    args: {
        defaultMonth: new Date(2026, 2),
        disabled: true,
        mode: 'single',
        selected: new Date(2026, 2, 15),
    },
};
