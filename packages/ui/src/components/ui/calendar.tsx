import * as React from 'react';
import { DayPicker, type DayPickerProps } from 'react-day-picker';

import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { ChevronLeft, ChevronRight } from 'lucide-react';

type CalendarProps = DayPickerProps & {
    /**
     * Additional CSS class names applied to the root element.
     */
    className?: string;
};

/**
 * A styled calendar component built on top of react-day-picker.
 *
 * Accepts all react-day-picker props plus `className` for the root wrapper.
 * Month and day names follow the I18N provider's locale, unless a `locale`
 * (from date-fns) is given.
 */
const selectClasses = cn(
    'appearance-none',
    'bg-transparent',
    'border',
    'border-input',
    'cursor-pointer',
    'font-medium',
    'h-7',
    'outline-none',
    'px-2',
    'rounded-md',
    'text-sm',
);

function Calendar({ className, locale, ...props }: CalendarProps) {
    const { locale: i18nLocale } = useI18N();
    return (
        <DayPicker
            captionLayout="dropdown"
            className={cn('p-3', className)}
            classNames={{
                button_next: cn(
                    'cursor-pointer',
                    'flex',
                    'h-7',
                    'hover:bg-accent',
                    'hover:text-accent-foreground',
                    'items-center',
                    'justify-center',
                    'outline-none',
                    'rounded-md',
                    'shrink-0',
                    'w-7',
                ),
                button_previous: cn(
                    'cursor-pointer',
                    'flex',
                    'h-7',
                    'hover:bg-accent',
                    'hover:text-accent-foreground',
                    'items-center',
                    'justify-center',
                    'outline-none',
                    'rounded-md',
                    'shrink-0',
                    'w-7',
                ),
                caption_label: cn('sr-only'),
                day: cn(
                    'cursor-pointer',
                    'flex',
                    'h-9',
                    'items-center',
                    'justify-center',
                    'p-0',
                    'rounded-md',
                    'text-center',
                    'text-sm',
                    'w-9',
                ),
                disabled: cn('text-muted-foreground', 'opacity-50'),
                dropdown: selectClasses,
                dropdowns: cn('flex', 'gap-2', 'items-center'),
                hidden: 'invisible',
                month: cn('flex', 'flex-col', 'gap-4'),
                month_caption: cn(
                    'flex',
                    'flex-1',
                    'items-center',
                    'justify-center',
                ),
                month_grid: cn('border-collapse', 'w-full'),
                months: cn('flex', 'flex-col', 'gap-4'),
                nav: cn('flex', 'items-center', 'justify-between', 'w-full'),
                outside: cn(
                    'text-muted-foreground',
                    'aria-selected:text-muted-foreground',
                ),
                range_end: 'rounded-e-md',
                range_middle: cn(
                    'aria-selected:bg-accent',
                    'aria-selected:text-accent-foreground',
                    'rounded-none',
                ),
                range_start: 'rounded-s-md',
                selected: cn(
                    'bg-primary',
                    'focus:bg-primary',
                    'focus:text-primary-foreground',
                    'hover:bg-primary',
                    'hover:text-primary-foreground',
                    'text-primary-foreground',
                ),
                today: cn('bg-accent', 'text-accent-foreground'),
                week: 'flex',
                weekday: cn(
                    'font-normal',
                    'h-9',
                    'text-muted-foreground',
                    'text-xs',
                    'w-9',
                ),
                weekdays: 'flex',
            }}
            components={{
                Chevron: ({ orientation }) =>
                    orientation === 'left' ? (
                        <ChevronLeft className={cn('size-4')} />
                    ) : (
                        <ChevronRight className={cn('size-4')} />
                    ),
            }}
            data-slot="calendar"
            endMonth={new Date(new Date().getFullYear() + 10, 11)}
            locale={locale ?? i18nLocale.dateFnsLocale}
            showOutsideDays
            startMonth={new Date(1900, 0)}
            {...props}
        />
    );
}

export { Calendar, type CalendarProps };
