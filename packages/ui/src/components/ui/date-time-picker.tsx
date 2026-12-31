import * as React from 'react';
import type { Matcher } from 'react-day-picker';

import { DateTime } from '@busypeople/lib/time/types';
import { Button } from '@busypeople/ui/components/button';
import { Calendar } from '@busypeople/ui/components/calendar';
import { Input } from '@busypeople/ui/components/input';
import { Label } from '@busypeople/ui/components/label';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@busypeople/ui/components/popover';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { calendarDay, pickedDay } from '@busypeople/ui/lib/calendar-day';
import { cn } from '@busypeople/ui/lib/utils';

import { CalendarClock } from 'lucide-react';

/** The time picked by default for a day without one. */
const DEFAULT_TIME = { hour: 12, minute: 0 };

interface IDateTimePickerProps {
    /** The ids of what describes it (help, error). */
    'aria-describedby'?: string;
    /** Its value isn't right: red, and said to assistive technologies. */
    'aria-invalid'?: boolean;
    /** Additional CSS class names applied to the trigger button. */
    className?: string;
    /** Whether the picker is disabled. */
    disabled?: boolean;
    /** Days that can't be picked, as react-day-picker matchers. */
    disabledDays?: Matcher | Matcher[];
    /** The trigger button's id, for a label's `htmlFor`. */
    id?: string;
    /** Fired when the day or the time changes. */
    onChange?: (value: DateTime | undefined) => void;
    /** Shown when nothing is picked. */
    placeholder?: string;
    /**
     * Must be filled: said to assistive technologies (`aria-required`).
     */
    required?: boolean;
    /** The picked date and time, in `zone`. */
    value?: DateTime;
    /** The time zone of what is picked (IANA name); the app's by default. */
    zone?: string;
}

/**
 * A date and a time: a button opening a calendar with a time field under
 * it. Picking a day keeps the time (noon by default); the time changes in
 * place. Names and formats follow the I18N provider's locale.
 */
function DateTimePicker({
    'aria-describedby': describedBy,
    'aria-invalid': invalid,
    className,
    disabled,
    disabledDays,
    id,
    onChange,
    placeholder,
    required,
    value,
    zone,
}: IDateTimePickerProps) {
    const { __, locale } = useI18N();
    const [open, setOpen] = React.useState(false);
    const timeId = React.useId();
    const luxonLocale = locale?.luxonCode ?? 'en-US';

    const display = value
        ? value.setLocale(luxonLocale).toLocaleString(DateTime.DATETIME_MED)
        : placeholder || __('Pick a date and time');

    const pickDay = (day: Date | undefined) => {
        if (!day) return;
        const time = value
            ? { hour: value.hour, minute: value.minute }
            : DEFAULT_TIME;
        onChange?.(pickedDay(day, zone).set(time));
    };

    const pickTime = (text: string) => {
        const [hour, minute] = text.split(':').map(Number);
        if (Number.isNaN(hour) || Number.isNaN(minute)) return;
        const base = value ?? DateTime.now().setZone(zone).startOf('day');
        onChange?.(base.set({ hour, millisecond: 0, minute, second: 0 }));
    };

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
                    data-slot="date-time-picker"
                    disabled={disabled}
                    id={id}
                    type="button"
                    variant="outline"
                >
                    <CalendarClock className={cn('size-4')} />
                    {display}
                </Button>
            </PopoverTrigger>
            <PopoverContent
                align="start"
                className={cn(
                    'flex',
                    'flex-col',
                    'gap-2',
                    'p-0',
                    'pb-3',
                    'w-auto',
                )}
            >
                <Calendar
                    defaultMonth={value && calendarDay(value)}
                    disabled={disabledDays}
                    mode="single"
                    selected={value && calendarDay(value)}
                    today={calendarDay(DateTime.now().setZone(zone))}
                    onSelect={pickDay}
                />
                <div className={cn('flex', 'gap-2', 'items-center', 'px-3')}>
                    <Label htmlFor={timeId}>{__('Time')}</Label>
                    <Input
                        className={cn('w-32')}
                        id={timeId}
                        step="300"
                        type="time"
                        value={value ? value.toFormat('HH:mm') : ''}
                        onChange={(e) => pickTime(e.target.value)}
                    />
                    <Button
                        className={cn('ml-auto')}
                        size="sm"
                        type="button"
                        onClick={() => setOpen(false)}
                    >
                        {__('Done')}
                    </Button>
                </div>
            </PopoverContent>
        </Popover>
    );
}

export { DateTimePicker, type IDateTimePickerProps };
