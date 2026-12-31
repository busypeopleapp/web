import * as React from 'react';
import type { Matcher } from 'react-day-picker';

import { DateTime } from '@busypeople/lib/time/types';
import { Button } from '@busypeople/ui/components/button';
import { Calendar } from '@busypeople/ui/components/calendar';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@busypeople/ui/components/popover';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { calendarDay, pickedDay } from '@busypeople/ui/lib/calendar-day';
import { cn } from '@busypeople/ui/lib/utils';

import type { Locale as DateFnsLocale } from 'date-fns';
import { CalendarIcon } from 'lucide-react';

interface IDatePickerProps {
    /** The ids of what describes it (help, error). */
    'aria-describedby'?: string;
    /** Its value isn't right: red, and said to assistive technologies. */
    'aria-invalid'?: boolean;
    /**
     * Additional CSS class names applied to the trigger button.
     */
    className?: string;
    /**
     * date-fns locale for formatting the displayed date and calendar labels.
     * Defaults to the locale of the I18N provider.
     */
    dateFnsLocale?: DateFnsLocale;
    /**
     * Whether the date picker is disabled.
     *
     * @defaultValue false
     */
    disabled?: boolean;
    /**
     * Days that can't be picked, as react-day-picker matchers (for example
     * `{ before: date }` or `{ dayOfWeek: [0, 6] }`).
     */
    disabledDays?: Matcher | Matcher[];
    /**
     * The trigger button's id, for a label's `htmlFor`.
     */
    id?: string;
    /**
     * Callback fired when a date is selected.
     */
    onChange?: (date: DateTime | undefined) => void;
    /**
     * Placeholder text shown when no date is selected.
     */
    placeholder?: string;
    /**
     * Must be filled: said to assistive technologies (`aria-required`).
     */
    required?: boolean;
    /**
     * The day marked as today, and the month first shown; the browser's by
     * default.
     */
    today?: DateTime;
    /**
     * The currently selected date as a luxon DateTime.
     */
    value?: DateTime;
}

/**
 * A date picker component composed of a Popover trigger button and a Calendar.
 *
 * Month and day names and the displayed date follow the I18N provider's
 * locale, unless a `dateFnsLocale` is given.
 * Uses luxon DateTime for value and onChange.
 */
function DatePicker({
    'aria-describedby': describedBy,
    'aria-invalid': invalid,
    className,
    dateFnsLocale: dateFnsLocaleProp,
    disabled,
    disabledDays,
    id,
    onChange,
    placeholder,
    required,
    today,
    value,
}: IDatePickerProps) {
    const { __, locale } = useI18N();
    const dateFnsLocale = dateFnsLocaleProp ?? locale.dateFnsLocale;
    const [open, setOpen] = React.useState(false);

    const resolvedPlaceholder = placeholder || __('Pick a date');

    const displayValue = value
        ? value
              .setLocale(dateFnsLocale?.code ?? 'en-US')
              .toLocaleString(DateTime.DATE_MED)
        : resolvedPlaceholder;

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button
                    aria-describedby={describedBy}
                    aria-invalid={invalid || undefined}
                    aria-required={required || undefined}
                    className={cn(
                        'font-normal',
                        'justify-start',
                        'text-left',
                        'w-full',

                        !value && 'text-muted-foreground',
                        className,
                    )}
                    data-slot="date-picker"
                    disabled={disabled}
                    id={id}
                    variant="outline"
                >
                    <CalendarIcon className={cn('size-4')} />
                    {displayValue}
                </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className={cn('p-0', 'w-auto')}>
                <Calendar
                    defaultMonth={value && calendarDay(value)}
                    disabled={disabledDays}
                    locale={dateFnsLocaleProp}
                    mode="single"
                    selected={value && calendarDay(value)}
                    today={today && calendarDay(today)}
                    onSelect={(date) => {
                        onChange?.(date ? pickedDay(date) : undefined);
                        setOpen(false);
                    }}
                />
            </PopoverContent>
        </Popover>
    );
}

export { DatePicker, type IDatePickerProps };
