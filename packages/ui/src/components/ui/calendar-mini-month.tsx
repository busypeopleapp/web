import * as React from 'react';

import { viewRange, type Weekday } from '@busypeople/lib/calendars/range';
import { Button } from '@busypeople/ui/components/button';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { DateTime } from 'luxon';

interface ICalendarMiniMonthProps {
    first: Weekday;
    onSelect: (day: DateTime) => void;
    /** The days shown in the main view, highlighted. */
    range?: { from: DateTime; to: DateTime };
    /** The selected day: its month shown at first. */
    selected: DateTime;
}

/** A small month to pick a day, with its own month navigation. */
export function CalendarMiniMonth({
    first,
    onSelect,
    range,
    selected,
}: ICalendarMiniMonthProps) {
    const { __, locale } = useI18N();
    const lang = locale.luxonCode;
    const [month, setMonth] = React.useState(() => selected.startOf('month'));
    // Another selection elsewhere: its month.
    React.useEffect(() => {
        setMonth(selected.startOf('month'));
    }, [selected]);
    const { days } = viewRange('month', month, first);
    const today = DateTime.now();

    return (
        <div
            className={cn('flex', 'flex-col', 'gap-1')}
            data-slot="calendar-mini-month"
        >
            <div className={cn('flex', 'items-center', 'justify-between')}>
                <span
                    className={cn(
                        'first-letter:uppercase',
                        'font-medium',
                        'text-sm',
                    )}
                >
                    {month.setLocale(lang).toFormat('LLLL yyyy')}
                </span>
                <div className={cn('flex')}>
                    <Button
                        aria-label={__('Previous month')}
                        size="icon-sm"
                        title={__('Previous month')}
                        type="button"
                        variant="ghost"
                        onClick={() => setMonth((m) => m.minus({ months: 1 }))}
                    >
                        <ChevronLeft />
                    </Button>
                    <Button
                        aria-label={__('Next month')}
                        size="icon-sm"
                        title={__('Next month')}
                        type="button"
                        variant="ghost"
                        onClick={() => setMonth((m) => m.plus({ months: 1 }))}
                    >
                        <ChevronRight />
                    </Button>
                </div>
            </div>
            <div
                className={cn('grid', 'grid-cols-7', 'text-center', 'text-xs')}
            >
                {days.slice(0, 7).map((d) => (
                    <span
                        className={cn('py-1', 'text-muted-foreground')}
                        key={d.weekday}
                    >
                        {d.setLocale(lang).toFormat('ccccc')}
                    </span>
                ))}
                {days.map((d) => {
                    const inRange = range && d >= range.from && d < range.to;
                    return (
                        <button
                            aria-current={
                                d.hasSame(selected, 'day') ? 'date' : undefined
                            }
                            aria-label={d
                                .setLocale(lang)
                                .toLocaleString(DateTime.DATE_FULL)}
                            className={cn(
                                'flex',
                                'hover:bg-accent',
                                'items-center',
                                'justify-center',
                                'mx-auto',
                                'rounded-full',
                                'size-7',

                                !d.hasSame(month, 'month') &&
                                    'text-muted-foreground',
                                inRange && 'bg-accent',
                                d.hasSame(today, 'day') && 'font-bold',
                                d.hasSame(today, 'day') && 'text-primary',
                                d.hasSame(selected, 'day') && 'bg-primary',
                                d.hasSame(selected, 'day') &&
                                    'text-primary-foreground',
                            )}
                            key={d.toISODate()}
                            type="button"
                            onClick={() => onSelect(d)}
                        >
                            {d.day}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
