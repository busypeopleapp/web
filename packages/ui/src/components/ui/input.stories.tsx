import { useContext, useState } from 'react';

import { parseDuration } from '@busypeople/lib/time/duration';
import { DateTime } from '@busypeople/lib/time/types';
import en_US from '@busypeople/locales/en_US';
import fr_FR from '@busypeople/locales/fr_FR';
import locales from '@busypeople/locales/list';
import { ILocale } from '@busypeople/locales/types/locale';
import { Input } from '@busypeople/ui/components/input';
import I18NContext from '@busypeople/ui/hooks/i18n/context';
import { cn } from '@busypeople/ui/lib/utils';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';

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

const meta: Meta<typeof Input> = {
    args: {
        onChange: fn(),
    },
    argTypes: {
        type: {
            control: 'select',
            options: [
                'date',
                'datetime',
                'duration',
                'email',
                'number',
                'password',
                'search',
                'tel',
                'text',
                'url',
            ],
        },
    },
    component: Input,
    tags: ['autodocs'],
    title: 'UI/Input',
};

export default meta;
type Story = StoryObj<typeof Input>;

export const Default: Story = {
    args: { placeholder: 'Enter text...' },
    play: async function ({ canvas }) {
        const input = canvas.getByRole('textbox');

        await expect(input).toBeInTheDocument();
        await expect(input).toHaveAttribute('data-slot', 'input');
        await expect(
            canvas.getByPlaceholderText('Enter text...'),
        ).toBeInTheDocument();
    },
};

export const Password: Story = {
    args: { placeholder: 'Enter password...', type: 'password' },
    play: async function ({ canvas }) {
        const input = canvas.getByPlaceholderText('Enter password...');

        await expect(input).toHaveAttribute('type', 'password');
        await expect(input).toHaveAttribute('data-slot', 'input');

        const toggle = canvas.getByRole('button', { name: 'Show password' });

        await expect(toggle).toBeInTheDocument();
        await expect(toggle).toHaveAttribute('data-slot', 'input-toggle');
    },
};

export const Email: Story = {
    args: { placeholder: 'email@example.com', type: 'email' },
    play: async function ({ canvas }) {
        const input = canvas.getByRole('textbox');

        await expect(input).toHaveAttribute('type', 'email');
    },
};

/** By default, password managers are told to leave a field alone. */
export const IgnoresPasswordManagers: Story = {
    args: { placeholder: 'Project name' },
    play: async function ({ canvas }) {
        const input = canvas.getByRole('textbox');

        await expect(input).toHaveAttribute('autocomplete', 'off');
        await expect(input).toHaveAttribute('data-1p-ignore', 'true');
        await expect(input).toHaveAttribute('data-lpignore', 'true');
        await expect(input).toHaveAttribute('data-bwignore', 'true');
        await expect(input).toHaveAttribute('data-form-type', 'other');
    },
};

/** The user's own credential (its `autoComplete` says so): kept. */
export const KeepsPasswordManagersForCredentials: Story = {
    args: { autoComplete: 'email', type: 'email' },
    play: async function ({ canvas }) {
        const input = canvas.getByRole('textbox');

        await expect(input).toHaveAttribute('autocomplete', 'email');
        await expect(input).not.toHaveAttribute('data-1p-ignore');
        await expect(input).not.toHaveAttribute('data-lpignore');
    },
};

/** A password field: kept, unless forced (a password not the user's). */
export const PasswordKeepsPasswordManagers: Story = {
    args: { placeholder: 'Password', type: 'password' },
    play: async function ({ canvasElement }) {
        const input = canvasElement.querySelector('input')!;

        await expect(input).not.toHaveAttribute('data-1p-ignore');
    },
};

/** Forced on a credential: someone else's password. */
export const ForcedIgnore: Story = {
    args: {
        autoComplete: 'new-password',
        ignorePasswordManagers: true,
        type: 'password',
    },
    play: async function ({ canvasElement }) {
        const input = canvasElement.querySelector('input')!;

        await expect(input).toHaveAttribute('autocomplete', 'off');
        await expect(input).toHaveAttribute('data-1p-ignore', 'true');
    },
};

/** Required: said to assistive technologies, not checked by the browser. */
export const Required: Story = {
    args: { required: true },
    play: async function ({ canvas }) {
        const input = canvas.getByRole('textbox');

        await expect(input).toHaveAttribute('aria-required', 'true');
        await expect(input).not.toHaveAttribute('required');
    },
};

export const Disabled: Story = {
    args: { disabled: true, placeholder: 'Disabled input' },
    play: async function ({ canvas }) {
        const input = canvas.getByRole('textbox');

        await expect(input).toBeDisabled();
    },
};

export const WithValue: Story = {
    args: { defaultValue: 'Hello world' },
    play: async function ({ canvas }) {
        const input = canvas.getByRole('textbox');

        await expect(input).toHaveValue('Hello world');
    },
};

export const WithClassName: Story = {
    args: { className: 'custom-class', placeholder: 'Styled input' },
    play: async function ({ canvas }) {
        const input = canvas.getByRole('textbox');

        await expect(input).toHaveClass('custom-class');
    },
};

export const UserInput: Story = {
    args: { placeholder: 'Type here...' },
    play: async function ({ args, canvas }) {
        const input = canvas.getByRole('textbox');

        await userEvent.type(input, 'Hello');
        await expect(input).toHaveValue('Hello');
        await expect(args.onChange).toHaveBeenCalled();
    },
};

export const PasswordToggle: Story = {
    args: { defaultValue: 'secret123', type: 'password' },
    play: async function ({ canvas }) {
        const input = canvas.getByDisplayValue('secret123');
        const toggle = canvas.getByRole('button', { name: 'Show password' });

        // Initial state: password hidden, eye-off icon
        await expect(input).toHaveAttribute('type', 'password');
        await expect(toggle).toHaveAttribute('aria-label', 'Show password');
        await expect(toggle.querySelector('svg')).toHaveClass('lucide-eye-off');

        // Click: password revealed, eye icon
        await userEvent.click(toggle);
        await expect(input).toHaveAttribute('type', 'text');
        await expect(toggle).toHaveAttribute('aria-label', 'Hide password');
        await expect(toggle.querySelector('svg')).toHaveClass('lucide-eye');

        // Click again: back to hidden, eye-off icon
        await userEvent.click(toggle);
        await expect(input).toHaveAttribute('type', 'password');
        await expect(toggle).toHaveAttribute('aria-label', 'Show password');
        await expect(toggle.querySelector('svg')).toHaveClass('lucide-eye-off');
    },
};

export const PasswordDisabled: Story = {
    args: {
        disabled: true,
        placeholder: 'Disabled password',
        type: 'password',
    },
    play: async function ({ canvas }) {
        const input = canvas.getByPlaceholderText('Disabled password');

        await expect(input).toBeDisabled();

        const toggle = canvas.getByRole('button', { name: 'Show password' });

        await expect(toggle).toBeDisabled();
    },
};

export const PasswordNotRevealable: Story = {
    args: {
        defaultValue: 'stored-secret',
        placeholder: 'Stored key',
        revealable: false,
        type: 'password',
    },
    play: async function ({ canvas }) {
        const input = canvas.getByPlaceholderText('Stored key');

        await expect(input).toHaveAttribute('type', 'password');
        await expect(
            canvas.queryByRole('button', { name: 'Show password' }),
        ).not.toBeInTheDocument();
    },
};

export const Clearable: Story = {
    args: { clearable: true, defaultValue: 'Some text', onClear: fn() },
    play: async function ({ args, canvas }) {
        const input = canvas.getByRole('textbox');
        const clearBtn = canvas.getByRole('button', { name: 'Clear' });

        await expect(input).toHaveValue('Some text');
        await expect(clearBtn).toBeInTheDocument();
        await expect(clearBtn).toHaveAttribute('data-slot', 'input-clear');
        await expect(clearBtn.querySelector('svg')).toHaveClass(
            'lucide-circle-x',
        );

        await userEvent.click(clearBtn);
        await expect(input).toHaveValue('');
        await expect(args.onClear).toHaveBeenCalledOnce();
    },
};

export const ClearableDisabled: Story = {
    args: { clearable: true, defaultValue: 'Cannot clear', disabled: true },
    play: async function ({ canvas }) {
        const input = canvas.getByRole('textbox');
        const clearBtn = canvas.getByRole('button', { name: 'Clear' });

        await expect(input).toBeDisabled();
        await expect(clearBtn).toBeDisabled();
    },
};

export const ClearableEmpty: Story = {
    args: { clearable: true, onClear: fn(), placeholder: 'Type something...' },
    play: async function ({ args, canvas }) {
        const input = canvas.getByRole('textbox');
        const clearBtn = canvas.getByRole('button', { name: 'Clear' });

        await expect(input).toHaveValue('');

        await userEvent.type(input, 'Hello');
        await expect(input).toHaveValue('Hello');

        await userEvent.click(clearBtn);
        await expect(input).toHaveValue('');
        await expect(args.onClear).toHaveBeenCalledOnce();
    },
};

const DurationHarness = () => {
    const [locale, setLocale] = useState<ILocale>(en_US);
    const [value, setValue] = useState('');

    const parsed = value ? parseDuration(value, locale) : null;
    const formatted = parsed
        ? parsed.reconfigure({ locale: locale.luxonCode }).rescale().toHuman()
        : null;
    const hasError = value.length > 0 && !parsed;

    return (
        <div className={cn('flex', 'flex-col', 'gap-2', 'w-80')}>
            <LocaleSelect value={locale} onChange={setLocale} />
            <Input
                type="duration"
                value={value}
                onChange={(e) => setValue(e.target.value)}
            />
            {formatted && (
                <p
                    className={cn('text-muted-foreground', 'text-sm')}
                    data-testid="parsed"
                >
                    {formatted}
                </p>
            )}
            {hasError && (
                <p
                    className={cn('text-destructive', 'text-sm')}
                    data-testid="error"
                >
                    Invalid duration
                </p>
            )}
        </div>
    );
};

export const DurationInput: Story = {
    play: async function ({ canvas }) {
        const input = canvas.getByRole('textbox');

        await expect(input).toHaveAttribute('type', 'text');

        const hint = canvas.getByRole('button', {
            name: 'Duration format help',
        });

        await expect(hint).toBeInTheDocument();
        await expect(hint).toHaveAttribute('data-slot', 'input-hint');
        await expect(canvas.getByTestId('locale-select')).toBeInTheDocument();

        // Type a valid duration — parsed value is shown
        await userEvent.type(input, '1h30m');
        await expect(canvas.getByTestId('parsed')).toHaveTextContent(
            '1 hour, 30 minutes',
        );

        // Clear and type invalid input — error is shown
        await userEvent.clear(input);
        await userEvent.type(input, 'abc');
        await expect(canvas.getByTestId('error')).toHaveTextContent(
            'Invalid duration',
        );
    },
    render: () => <DurationHarness />,
};

const DateInputHarness = () => {
    const [locale, setLocale] = useState<ILocale>(en_US);
    const [date, setDate] = useState<DateTime | undefined>(
        DateTime.local(2026, 3, 15),
    );

    return (
        <div className={cn('flex', 'flex-col', 'gap-2', 'w-80')}>
            <LocaleSelect value={locale} onChange={setLocale} />
            <Input
                dateFnsLocale={locale.dateFnsLocale}
                dateTimeValue={date}
                type="date"
                onDateTimeChange={setDate}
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

export const DateInput: Story = {
    play: async function ({ canvasElement }) {
        const canvas = within(canvasElement);
        const body = within(canvasElement.ownerDocument.body);
        const trigger = canvas.getByRole('button');

        await expect(trigger).toHaveAttribute('data-slot', 'input-date');
        await expect(canvas.getByTestId('iso')).toHaveTextContent(
            'ISO: 2026-03-15',
        );

        // Open calendar and select a different day
        await userEvent.click(trigger);
        await userEvent.click(body.getByText('20'));

        // Popover closes, date updated
        await expect(canvas.getByTestId('iso')).toHaveTextContent(
            'ISO: 2026-03-20',
        );
    },
    render: () => <DateInputHarness />,
};

const DateTimeInputHarness = () => {
    const [locale, setLocale] = useState<ILocale>(en_US);
    const [date, setDate] = useState<DateTime | undefined>(
        DateTime.local(2026, 3, 15, 14, 30),
    );

    return (
        <div className={cn('flex', 'flex-col', 'gap-2', 'w-80')}>
            <LocaleSelect value={locale} onChange={setLocale} />
            <Input
                dateFnsLocale={locale.dateFnsLocale}
                dateTimeValue={date}
                type="datetime"
                onDateTimeChange={setDate}
            />
            {date && (
                <p
                    className={cn('text-muted-foreground', 'text-sm')}
                    data-testid="iso"
                >
                    ISO: {date.toISO()}
                </p>
            )}
        </div>
    );
};

export const DateTimeInput: Story = {
    play: async function ({ canvasElement }) {
        const canvas = within(canvasElement);
        const body = within(canvasElement.ownerDocument.body);
        const trigger = canvas.getByRole('button');

        await expect(trigger).toHaveAttribute('data-slot', 'input-datetime');
        await expect(canvas.getByTestId('locale-select')).toBeInTheDocument();
        await expect(canvas.getByTestId('iso')).toBeInTheDocument();

        // Open the popover
        await userEvent.click(trigger);

        // Calendar and time input are visible
        await expect(body.getByLabelText('Time')).toBeInTheDocument();

        // Select a different day
        await userEvent.click(body.getByText('20'));

        // Date updated, time preserved
        await expect(canvas.getByTestId('iso')).toHaveTextContent('2026-03-20');
        await expect(canvas.getByTestId('iso')).toHaveTextContent('14:30');
    },
    render: () => <DateTimeInputHarness />,
};

const DateTimeWithSecondsHarness = () => {
    const [locale, setLocale] = useState<ILocale>(en_US);
    const [date, setDate] = useState<DateTime | undefined>(
        DateTime.local(2026, 3, 15, 14, 30, 45),
    );

    return (
        <div className={cn('flex', 'flex-col', 'gap-2', 'w-80')}>
            <LocaleSelect value={locale} onChange={setLocale} />
            <Input
                dateFnsLocale={locale.dateFnsLocale}
                dateTimeValue={date}
                showSeconds
                type="datetime"
                onDateTimeChange={setDate}
            />
            {date && (
                <p
                    className={cn('text-muted-foreground', 'text-sm')}
                    data-testid="iso-secs"
                >
                    ISO: {date.toISO()}
                </p>
            )}
        </div>
    );
};

export const DateTimeWithSeconds: Story = {
    play: async function ({ canvasElement }) {
        const canvas = within(canvasElement);
        const body = within(canvasElement.ownerDocument.body);
        const trigger = canvas.getByRole('button');

        // Display includes seconds (may be 12h or 24h format depending on locale)
        await expect(trigger).toHaveTextContent(/30:45/);

        // Open the popover
        await userEvent.click(trigger);

        // Time input has step="1" for seconds
        const timeInput = body.getByLabelText('Time');

        await expect(timeInput).toHaveAttribute('step', '1');
    },
    render: () => <DateTimeWithSecondsHarness />,
};

const TimeHarness = ({ locale }: { locale: ILocale }) => {
    const [time, setTime] = useState('18:15');
    const i18n = useContext(I18NContext);

    return (
        <I18NContext.Provider value={{ ...i18n, locale }}>
            <label htmlFor="time">Time</label>
            <Input
                id="time"
                // As the form fields pass it, when they have none.
                placeholder={undefined}
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
            />
            <output data-testid="value">{time}</output>
        </I18NContext.Provider>
    );
};

/** In French, whatever the browser's language: 24 hours, no AM or PM. */
export const TimeInFrench: Story = {
    play: async function ({ canvas }) {
        const time = canvas.getByLabelText('Time');
        const value = canvas.getByTestId('value');
        await expect(time).toHaveValue('18:15');

        // Clicked, then typed over, with or without a separator.
        await userEvent.click(time);
        await userEvent.keyboard('0930');
        await expect(value).toHaveTextContent('09:30');
        await userEvent.tab();
        await expect(time).toHaveValue('09:30');

        // Half-typed, the value stays; left, the time is completed.
        await userEvent.click(time);
        await userEvent.keyboard('14');
        await expect(value).toHaveTextContent('09:30');
        await userEvent.tab();
        await expect(value).toHaveTextContent('14:00');
        await expect(time).toHaveValue('14:00');

        // The arrows change the hours, then the minutes.
        await userEvent.click(time);
        await userEvent.keyboard('{ArrowUp}');
        await expect(value).toHaveTextContent('15:00');
        await userEvent.keyboard('{End}{ArrowDown}');
        await expect(value).toHaveTextContent('14:59');

        // What is no time empties the field.
        await userEvent.clear(time);
        await userEvent.keyboard('99:99{Enter}');
        await expect(value).toBeEmptyDOMElement();
        await userEvent.tab();
        await expect(time).toHaveValue('');
        await expect(time).toHaveAttribute('placeholder', '--:--');
    },
    render: () => <TimeHarness locale={fr_FR} />,
};

/** In American English: AM and PM, and the value still on 24 hours. */
export const TimeInEnglish: Story = {
    play: async function ({ canvas }) {
        const time = canvas.getByLabelText('Time');
        const value = canvas.getByTestId('value');
        await expect(time).toHaveValue('6:15 PM');

        await userEvent.click(time);
        await userEvent.keyboard('7:20 pm');
        await expect(value).toHaveTextContent('19:20');
        await userEvent.tab();
        await expect(time).toHaveValue('7:20 PM');

        await userEvent.click(time);
        await userEvent.keyboard('{End}{ArrowUp}');
        await expect(value).toHaveTextContent('07:20');
        await expect(time).toHaveValue('7:20 AM');
    },
    render: () => <TimeHarness locale={en_US} />,
};

export const WithMaxCharacters: Story = {
    args: { defaultValue: 'hello', maxCharacters: 64 },
    play: async function ({ canvas }) {
        const input = canvas.getByRole('textbox');

        await expect(input).toHaveAttribute('maxlength', '64');
        await expect(canvas.getByText('5/64')).toBeInTheDocument();
    },
};

export const MaxCharactersUpdatesOnInput: Story = {
    args: { maxCharacters: 30, placeholder: 'Type here...' },
    play: async function ({ canvas }) {
        const input = canvas.getByRole('textbox');

        await expect(canvas.getByText('0/30')).toBeInTheDocument();

        await userEvent.type(input, 'abc');

        await expect(canvas.getByText('3/30')).toBeInTheDocument();
    },
};
