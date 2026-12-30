import * as React from 'react';

import {
    formatClock,
    hasMeridiem,
    isWholeClock,
    parseClock,
    shiftClock,
} from '@busypeople/lib/time/clock';
import { DateTime } from '@busypeople/lib/time/types';
import type { DurationUnit } from '@busypeople/locales/types/locale';
import { Button } from '@busypeople/ui/components/button';
import { Calendar } from '@busypeople/ui/components/calendar';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@busypeople/ui/components/popover';
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from '@busypeople/ui/components/tooltip';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import type { Locale as DateFnsLocale } from 'date-fns';
import { CalendarIcon, CircleHelp, CircleX, Eye, EyeOff } from 'lucide-react';

/** What well-known password managers read as "leave this field alone". */
const PASSWORD_MANAGERS_IGNORE = {
    autoComplete: 'off',
    // 1Password.
    'data-1p-ignore': 'true',
    // Bitwarden.
    'data-bwignore': 'true',
    // Dashlane.
    'data-form-type': 'other',
    // LastPass.
    'data-lpignore': 'true',
} as const;

interface IInputProps extends React.ComponentProps<'input'> {
    /**
     * Additional CSS class names to apply to the input element.
     */
    className?: string;
    /**
     * When true, shows a clear button that resets the input value.
     *
     * @defaultValue false
     */
    clearable?: boolean;
    /**
     * date-fns locale for `type="date"` / `type="datetime"` calendar and display formatting.
     */
    dateFnsLocale?: DateFnsLocale;
    /**
     * The selected date/time as a luxon DateTime for `type="date"` or `type="datetime"`.
     */
    dateTimeValue?: DateTime;
    /**
     * Keeps password managers away: turns the browser's autofill off and
     * adds the attributes 1Password, LastPass, Bitwarden and Dashlane honor
     * (NordPass documents none). On by default, except for the user's own
     * credentials: a password field, or one whose `autoComplete` says what
     * it holds (`email`, `current-password`, `new-password`…). Set it to
     * force either way (a password that isn't the user's: true).
     */
    ignorePasswordManagers?: boolean;
    /**
     * Optional character limit. When set, the input's `maxLength` is enforced
     * and a small `current/max` counter is shown beneath it. Ignored for
     * `type="date"` and `type="datetime"`.
     */
    maxCharacters?: number;
    /**
     * For `type="duration"`, the largest unit to accept and display.
     * E.g. `"hours"` limits to hours, minutes, seconds, milliseconds.
     */
    maxUnit?: DurationUnit;
    /**
     * Callback fired when the clear button is clicked, after the input value
     * has been reset.
     */
    onClear?: () => void;
    /**
     * Callback fired when the date/time changes for `type="date"` or `type="datetime"`.
     */
    onDateTimeChange?: (date: DateTime | undefined) => void;
    /**
     * Must be filled: said to assistive technologies (`aria-required`).
     * Not the browser's own check, which forms leave to their schema.
     */
    required?: boolean;
    /**
     * For `type="password"`, shows the button that reveals the value. Turn
     * it off for a secret the user must never read back, such as a stored
     * key: it can still be typed over.
     *
     * @defaultValue true
     */
    revealable?: boolean;
    /**
     * When true, the `type="datetime"` time input includes seconds.
     *
     * @defaultValue false
     */
    showSeconds?: boolean;
    /**
     * Step interval for `type="number"`, `type="time"`, or `type="datetime-local"`.
     * Use `"1"` on time-based inputs to enable seconds.
     */
    step?: string;
    /**
     * The HTML input type attribute, plus custom types `"date"`, `"datetime"` and `"duration"`.
     *
     * @defaultValue 'text'
     */
    type?: React.HTMLInputTypeAttribute | 'date' | 'datetime' | 'duration';
}

const actionButtonClasses = cn(
    'absolute',
    'disabled:opacity-50',
    'disabled:pointer-events-none',
    'flex',
    'focus-visible:border-ring',
    'focus-visible:ring-[3px]',
    'focus-visible:ring-ring/50',
    'h-9',
    'hover:text-foreground',
    'inset-e-0',
    'items-center',
    'justify-center',
    'outline-none',
    'rounded-e-md',
    'text-muted-foreground/80',
    'top-0',
    'transition-[color,box-shadow]',
    'w-9',
);

const DURATION_UNIT_LABELS: Record<DurationUnit, string> = {
    days: 'days (d)',
    hours: 'hours (h)',
    milliseconds: 'milliseconds (ms)',
    minutes: 'minutes (m)',
    seconds: 'seconds (s)',
};

const DURATION_UNIT_ORDER: DurationUnit[] = [
    'days',
    'hours',
    'minutes',
    'seconds',
    'milliseconds',
];

function durationHint(
    __: (s: string) => string,
    maxUnit?: DurationUnit,
): string {
    const startIndex = maxUnit ? DURATION_UNIT_ORDER.indexOf(maxUnit) : 0;
    const units = DURATION_UNIT_ORDER.slice(Math.max(0, startIndex)).map(
        (u) => DURATION_UNIT_LABELS[u],
    );
    return __('Supported units') + ': ' + units.join(', ');
}

/** An event whose field holds another value than the text on screen. */
function withValue<E extends React.SyntheticEvent<HTMLInputElement>>(
    event: E,
    value: string,
): E {
    const { id, name } = event.currentTarget;
    return Object.create(event, {
        target: { value: { id, name, value } },
    }) as E;
}

/**
 * A time of day, shown and typed as the user's language writes it. The
 * browser's own `type="time"` follows the language of the browser instead,
 * and nothing in the page can change that. Its value stays `HH:mm`
 * (`HH:mm:ss` when `step` is under a minute), in `value` and in the events.
 */
function TimeInput({
    defaultValue,
    onBlur,
    onChange,
    onFocus,
    onKeyDown,
    onMouseUp,
    placeholder = '--:--',
    value,
    ...props
}: Omit<IInputProps, 'type'>) {
    const { locale } = useI18N();
    const code = locale?.luxonCode ?? 'en-US';
    const step = Number(props.step) || 60;
    const seconds = step < 60;

    const [own, setOwn] = React.useState(String(defaultValue ?? ''));
    // The text being typed, kept as is until the field is left.
    const [draft, setDraft] = React.useState<null | string>(null);
    const time = value === undefined ? own : String(value ?? '');

    // Focusing selects the text, so that typing replaces it: the click that
    // focuses must not put the caret back.
    const focusing = React.useRef(false);
    // Where to put the caret back once an arrow key changed the text.
    const caret = React.useRef<[HTMLInputElement, number] | null>(null);
    React.useLayoutEffect(() => {
        if (!caret.current) return;
        const [input, at] = caret.current;
        caret.current = null;
        input.setSelectionRange(at, at);
    });

    const send = (
        event: React.SyntheticEvent<HTMLInputElement>,
        next: string,
    ) => {
        if (next === time) return;
        setOwn(next);
        onChange?.(
            withValue(event, next) as React.ChangeEvent<HTMLInputElement>,
        );
    };

    /** Reads the text for good. What is no time empties the field. */
    const commit = (event: React.SyntheticEvent<HTMLInputElement>) => {
        // Untouched: a value with seconds must not lose them.
        const next =
            draft === null
                ? time
                : (parseClock(event.currentTarget.value, seconds) ?? '');
        send(event, next);
        return next;
    };

    /** The arrows change the part the caret is in, as the browser's do. */
    const shift = (
        event: React.KeyboardEvent<HTMLInputElement>,
        way: -1 | 1,
    ) => {
        const input = event.currentTarget;
        const from = parseClock(input.value, seconds);
        if (!from) return;
        event.preventDefault();
        const at = input.selectionStart ?? 0;
        const before = input.value.slice(0, at);
        const colons = before.split(':').length - 1;
        const by = /\s/.test(before)
            ? 12 * 3600
            : [3600, Math.max(step, 60), step][Math.min(colons, 2)];
        const next = shiftClock(from, way * by, seconds);
        const text = formatClock(next, code, seconds);
        // The hours may gain or lose a digit: count from the end.
        caret.current = [
            input,
            colons || by > 3600
                ? Math.max(0, at + text.length - input.value.length)
                : 0,
        ];
        setDraft(text);
        send(event, next);
    };

    return (
        <BaseInput
            inputMode={hasMeridiem(code) ? 'text' : 'numeric'}
            {...props}
            placeholder={placeholder}
            type="text"
            value={draft ?? formatClock(time, code, seconds)}
            onBlur={(event) => {
                const next = commit(event);
                focusing.current = false;
                setDraft(null);
                onBlur?.(withValue(event, next));
            }}
            onChange={(event) => {
                const text = event.target.value;
                setDraft(text);
                if (!text.trim()) return send(event, '');
                // Half-typed, it would send times nobody meant.
                const next = isWholeClock(text) && parseClock(text, seconds);
                if (next) send(event, next);
            }}
            onFocus={(event) => {
                focusing.current = true;
                event.currentTarget.select();
                onFocus?.(event);
            }}
            onKeyDown={(event) => {
                focusing.current = false;
                // Enter may send the form without leaving the field.
                if (event.key === 'Enter') commit(event);
                if (event.key === 'ArrowUp') shift(event, 1);
                if (event.key === 'ArrowDown') shift(event, -1);
                onKeyDown?.(event);
            }}
            onMouseUp={(event) => {
                if (focusing.current) event.preventDefault();
                focusing.current = false;
                onMouseUp?.(event);
            }}
        />
    );
}

/**
 * A styled text input component with built-in support for focus, disabled,
 * invalid, and file input states. When `type="password"`, a visibility toggle
 * icon is automatically appended. When `clearable` is true, a clear button
 * appears to reset the value.
 *
 * Custom types:
 * - `"date"` — calendar popover for date selection (uses luxon DateTime).
 * - `"datetime"` — calendar + time popover (uses luxon DateTime).
 * - `"duration"` — text input with format hint tooltip.
 * - `"time"` — time of day in the user's language, `HH:mm` as its value.
 *
 * For labels, helper text, and error messages, compose with {@link Field}
 * components.
 */
function Input(props: IInputProps) {
    return props.type === 'time' ? (
        <TimeInput {...props} />
    ) : (
        <BaseInput {...props} />
    );
}

function BaseInput({
    className,
    clearable,
    dateFnsLocale,
    dateTimeValue,
    defaultValue,
    ignorePasswordManagers,
    maxCharacters,
    maxUnit,
    onChange,
    onClear,
    onDateTimeChange,
    placeholder,
    required,
    revealable = true,
    showSeconds,
    type,
    value,
    ...props
}: IInputProps) {
    const { __ } = useI18N();
    const [visible, setVisible] = React.useState(false);
    const [dtOpen, setDtOpen] = React.useState(false);
    const inputRef = React.useRef<HTMLInputElement>(null);
    const isPassword = type === 'password';
    const hasToggle = isPassword && revealable;
    // The user's own credentials keep their password manager.
    const ignore =
        ignorePasswordManagers ??
        (!isPassword && (!props.autoComplete || props.autoComplete === 'off'));
    const isDuration = type === 'duration';
    const isDate = type === 'date';
    const isDateTime = type === 'datetime';
    const hasAction = hasToggle || clearable || isDuration;
    const showCounter = !isDate && !isDateTime && maxCharacters !== undefined;

    const [internalValue, setInternalValue] = React.useState(() =>
        String(defaultValue ?? ''),
    );
    const isControlled = value !== undefined;
    const currentValue = isControlled ? String(value ?? '') : internalValue;

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (!isControlled) {
            setInternalValue(e.target.value);
        }
        onChange?.(e);
    };

    const wrapWithCounter = (child: React.ReactNode) => {
        if (!showCounter) {
            return child;
        }
        return (
            <div
                className={cn('mb-5', 'relative')}
                data-slot="input-counter-wrapper"
            >
                {child}
                <div
                    aria-live="polite"
                    className={cn(
                        'absolute',
                        'left-0',
                        'mt-1',
                        'tabular-nums',
                        'text-muted-foreground',
                        'text-xs',
                        'top-full',
                    )}
                    data-slot="input-counter"
                >
                    {currentValue.length}/{maxCharacters}
                </div>
            </div>
        );
    };

    const resolvedPlaceholder =
        placeholder ||
        (type === 'email' ? __('you@example.com') : undefined) ||
        (isPassword ? __('Your password') : undefined) ||
        (isDuration ? __('e.g. 1h30m, 2d 4h, 90s') : undefined);

    const handleClear = () => {
        const input = inputRef.current;
        if (!input) return;
        const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
            window.HTMLInputElement.prototype,
            'value',
        )?.set;
        nativeInputValueSetter?.call(input, '');
        input.dispatchEvent(new Event('input', { bubbles: true }));
        onClear?.();
    };

    const inputElement = (
        <input
            aria-required={required || undefined}
            className={cn(
                'aria-invalid:border-destructive',
                'aria-invalid:ring-destructive/20',
                'bg-transparent',
                'border',
                'border-input',
                'dark:aria-invalid:ring-destructive/40',
                'dark:bg-input/30',
                'disabled:cursor-not-allowed',
                'disabled:opacity-50',
                'disabled:pointer-events-none',
                'file:bg-transparent',
                'file:border-0',
                'file:font-medium',
                'file:h-7',
                'file:inline-flex',
                'file:text-foreground',
                'file:text-sm',
                'focus-visible:border-ring',
                'focus-visible:ring-[3px]',
                'focus-visible:ring-ring/50',
                'h-9',
                'md:text-sm',
                'min-w-0',
                'outline-none',
                'placeholder:text-muted-foreground',
                'px-3',
                'py-1',
                'rounded-md',
                'selection:bg-primary',
                'selection:text-primary-foreground',
                'shadow-xs',
                'text-base',
                'transition-[color,box-shadow]',
                'w-full',

                hasAction && 'pe-9',
                className,
            )}
            data-slot="input"
            defaultValue={defaultValue}
            maxLength={maxCharacters}
            placeholder={resolvedPlaceholder}
            ref={inputRef}
            type={isPassword && visible ? 'text' : isDuration ? 'text' : type}
            value={value}
            onChange={handleChange}
            {...props}
            {...(ignore && PASSWORD_MANAGERS_IGNORE)}
        />
    );

    if (isDate) {
        const locale = dateFnsLocale;
        const jsDate = dateTimeValue?.toJSDate();

        const displayValue = dateTimeValue
            ? dateTimeValue
                  .setLocale(locale?.code ?? 'en-US')
                  .toLocaleString(DateTime.DATE_MED)
            : placeholder || __('Pick a date');

        return (
            <Popover open={dtOpen} onOpenChange={setDtOpen}>
                <PopoverTrigger asChild>
                    <Button
                        className={cn(
                            'font-normal',
                            'justify-start',
                            'text-left',
                            'w-full',

                            !dateTimeValue && 'text-muted-foreground',
                            className,
                        )}
                        data-slot="input-date"
                        disabled={props.disabled}
                        variant="outline"
                    >
                        <CalendarIcon className={cn('size-4')} />
                        {displayValue}
                    </Button>
                </PopoverTrigger>
                <PopoverContent align="start" className={cn('p-0', 'w-auto')}>
                    <Calendar
                        defaultMonth={jsDate}
                        locale={locale}
                        mode="single"
                        selected={jsDate}
                        onSelect={(day) => {
                            onDateTimeChange?.(
                                day ? DateTime.fromJSDate(day) : undefined,
                            );
                            setDtOpen(false);
                        }}
                    />
                </PopoverContent>
            </Popover>
        );
    }

    if (isDateTime) {
        const locale = dateFnsLocale;
        const jsDate = dateTimeValue?.toJSDate();
        const timeFmt = showSeconds ? 'HH:mm:ss' : 'HH:mm';
        const defaultTime = showSeconds ? '00:00:00' : '00:00';

        const displayValue = dateTimeValue
            ? dateTimeValue
                  .setLocale(locale?.code ?? 'en-US')
                  .toLocaleString(
                      showSeconds
                          ? DateTime.DATETIME_MED_WITH_SECONDS
                          : DateTime.DATETIME_MED,
                  )
            : placeholder || __('Pick a date and time');

        const timeStr = dateTimeValue
            ? dateTimeValue.toFormat(timeFmt)
            : defaultTime;

        const handleDateSelect = (day: Date | undefined) => {
            if (!day) return;
            const parts = timeStr.split(':').map(Number);
            const dt = DateTime.fromJSDate(day).set({
                hour: parts[0],
                millisecond: 0,
                minute: parts[1],
                second: parts[2] ?? 0,
            });
            onDateTimeChange?.(dt);
        };

        const handleTimeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
            const parts = e.target.value.split(':').map(Number);
            const base = dateTimeValue ?? DateTime.now();
            const dt = base.set({
                hour: parts[0],
                millisecond: 0,
                minute: parts[1],
                second: parts[2] ?? 0,
            });
            onDateTimeChange?.(dt);
        };

        return (
            <Popover open={dtOpen} onOpenChange={setDtOpen}>
                <PopoverTrigger asChild>
                    <Button
                        className={cn(
                            'font-normal',
                            'justify-start',
                            'text-left',
                            'w-full',

                            !dateTimeValue && 'text-muted-foreground',
                            className,
                        )}
                        data-slot="input-datetime"
                        disabled={props.disabled}
                        variant="outline"
                    >
                        <CalendarIcon className={cn('size-4')} />
                        {displayValue}
                    </Button>
                </PopoverTrigger>
                <PopoverContent align="start" className={cn('p-0', 'w-auto')}>
                    <Calendar
                        defaultMonth={jsDate}
                        locale={locale}
                        mode="single"
                        selected={jsDate}
                        onSelect={handleDateSelect}
                    />
                    <div
                        className={cn(
                            'border-t',
                            'flex',
                            'gap-2',
                            'items-center',
                            'px-4',
                            'py-3',
                        )}
                    >
                        <label
                            className={cn('text-muted-foreground', 'text-sm')}
                            htmlFor="datetime-time"
                        >
                            {__('Time')}
                        </label>
                        <TimeInput
                            className={cn('flex-1')}
                            id="datetime-time"
                            step={showSeconds ? '1' : undefined}
                            value={timeStr}
                            onChange={handleTimeChange}
                        />
                    </div>
                </PopoverContent>
            </Popover>
        );
    }

    if (!hasAction) {
        return wrapWithCounter(inputElement);
    }

    if (hasToggle) {
        const Icon = visible ? Eye : EyeOff;
        return wrapWithCounter(
            <div className={cn('relative')} data-slot="input-wrapper">
                {inputElement}
                <button
                    aria-label={
                        visible ? __('Hide password') : __('Show password')
                    }
                    className={actionButtonClasses}
                    data-slot="input-toggle"
                    disabled={props.disabled}
                    type="button"
                    onClick={() => setVisible((v) => !v)}
                >
                    <Icon size={16} />
                </button>
            </div>,
        );
    }

    if (isDuration) {
        return wrapWithCounter(
            <div className={cn('relative')} data-slot="input-wrapper">
                {inputElement}
                <TooltipProvider>
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <button
                                aria-label={__('Duration format help')}
                                className={actionButtonClasses}
                                data-slot="input-hint"
                                disabled={props.disabled}
                                tabIndex={-1}
                                type="button"
                            >
                                <CircleHelp size={16} />
                            </button>
                        </TooltipTrigger>
                        <TooltipContent>
                            {durationHint(__, maxUnit)}
                        </TooltipContent>
                    </Tooltip>
                </TooltipProvider>
            </div>,
        );
    }

    return wrapWithCounter(
        <div className={cn('relative')} data-slot="input-wrapper">
            {inputElement}
            <button
                aria-label={__('Clear')}
                className={actionButtonClasses}
                data-slot="input-clear"
                disabled={props.disabled}
                type="button"
                onClick={handleClear}
            >
                <CircleX size={16} />
            </button>
        </div>,
    );
}

export { Input, type IInputProps };
