import { allDayDates, allDaySpans } from '@busypeople/lib/calendars/layout';
import { compareStarts } from '@busypeople/lib/calendars/order';
import { CalendarItemMenu } from '@busypeople/ui/components/calendar-item-menu';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import {
    type ICalendarItem,
    itemStyle,
} from '@busypeople/ui/lib/calendar-items';
import { cn } from '@busypeople/ui/lib/utils';

import { DateTime } from 'luxon';

/** Rows of all-day bars, then timed lines, shown per day before "more". */
const MAX_BARS = 2;
const MAX_LINES = 3;

interface ICalendarMonthViewProps {
    /** Whole weeks covering the month, at local midnight. */
    days: DateTime[];
    items: ICalendarItem[];
    /** The month shown: other days dimmed. */
    month: DateTime;
    /** A click on a day's empty space: a new event that day. */
    onCreate?: (day: DateTime) => void;
    /** A day's number or its "more": that day alone. */
    onDay?: (day: DateTime) => void;
}

/**
 * A month as weeks: all-day items as bars across days, then each day's
 * timed items (time and title), with "+N more" past a few.
 */
export function CalendarMonthView({
    days,
    items,
    month,
    onCreate,
    onDay,
}: ICalendarMonthViewProps) {
    const { __n, locale } = useI18N();
    const lang = locale.luxonCode;
    const today = DateTime.now();
    const weeks = Array.from({ length: days.length / 7 }, (_, w) =>
        days.slice(w * 7, w * 7 + 7),
    );
    const timedOf = (day: DateTime) =>
        items
            .filter((i) => !i.all_day)
            .filter((i) => {
                const start = DateTime.fromISO(i.start).setZone(day.zone);
                const end = DateTime.fromISO(i.end).setZone(day.zone);
                return start < day.plus({ days: 1 }) && end > day;
            })
            .sort(compareStarts);
    const allDayCount = (day: DateTime) => {
        const date = day.toISODate()!;
        return items.filter((i) => {
            if (!i.all_day) return false;
            const { first, last } = allDayDates(i);
            return first <= date && last >= date;
        }).length;
    };

    return (
        <div
            className={cn(
                'border',
                'flex',
                'flex-1',
                'flex-col',
                'min-h-0',
                'rounded-md',
            )}
            data-slot="calendar-month-view"
        >
            <div className={cn('border-b', 'grid', 'grid-cols-7')}>
                {weeks[0]?.map((day) => (
                    <div
                        className={cn(
                            'py-1.5',
                            'text-center',
                            'text-muted-foreground',
                            'text-xs',
                            'uppercase',
                        )}
                        key={day.weekday}
                    >
                        {day.setLocale(lang).toFormat('ccc')}
                    </div>
                ))}
            </div>
            <div
                className={cn('flex-1', 'grid', 'min-h-0')}
                style={{
                    gridTemplateRows: `repeat(${weeks.length}, minmax(6rem, 1fr))`,
                }}
            >
                {weeks.map((week) => {
                    const spans = allDaySpans(items, week).filter(
                        (s) => s.row < MAX_BARS,
                    );
                    return (
                        <div
                            className={cn(
                                'border-b',
                                'grid',
                                'grid-cols-7',
                                'last:border-b-0',
                                'relative',
                            )}
                            key={week[0].toISODate()}
                        >
                            {week.map((day, i) => {
                                const timed = timedOf(day);
                                const shownBars = spans.filter(
                                    (s) => s.start <= i && s.start + s.span > i,
                                ).length;
                                const hidden =
                                    allDayCount(day) -
                                    shownBars +
                                    Math.max(0, timed.length - MAX_LINES);
                                return (
                                    <div
                                        className={cn(
                                            'border-l',
                                            'first:border-l-0',
                                            'flex',
                                            'flex-col',
                                            'gap-0.5',
                                            'min-w-0',
                                            'p-1',

                                            !day.hasSame(month, 'month') &&
                                                'bg-muted/40',
                                            onCreate && 'cursor-pointer',
                                        )}
                                        data-day={day.toISODate()}
                                        key={day.toISODate()}
                                        onClick={() => onCreate?.(day)}
                                    >
                                        <button
                                            className={cn(
                                                'flex',
                                                'font-medium',
                                                'hover:bg-accent',
                                                'items-center',
                                                'justify-center',
                                                'rounded-full',
                                                'self-start',
                                                'size-6',
                                                'text-xs',

                                                !day.hasSame(month, 'month') &&
                                                    'text-muted-foreground',
                                                day.hasSame(today, 'day') &&
                                                    'bg-primary',
                                                day.hasSame(today, 'day') &&
                                                    'text-primary-foreground',
                                            )}
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                onDay?.(day);
                                            }}
                                        >
                                            {day.day}
                                        </button>
                                        {/* Room for the bars, drawn over the week. */}
                                        <div
                                            aria-hidden
                                            style={{
                                                height: `${
                                                    Math.min(
                                                        MAX_BARS,
                                                        spans.reduce(
                                                            (n, s) =>
                                                                Math.max(
                                                                    n,
                                                                    s.row + 1,
                                                                ),
                                                            0,
                                                        ),
                                                    ) * 1.375
                                                }rem`,
                                            }}
                                        />
                                        {timed
                                            .slice(0, MAX_LINES)
                                            .map((item) => {
                                                const label = (
                                                    <>
                                                        <span
                                                            className={cn(
                                                                'rounded-full',
                                                                'shrink-0',
                                                                'size-2',
                                                            )}
                                                            style={{
                                                                backgroundColor:
                                                                    item.kind ===
                                                                    'busy'
                                                                        ? 'oklch(var(--muted-foreground))'
                                                                        : item.color ||
                                                                          'oklch(var(--primary))',
                                                            }}
                                                        />
                                                        <span
                                                            className={cn(
                                                                'shrink-0',
                                                                'text-muted-foreground',
                                                            )}
                                                        >
                                                            {DateTime.fromISO(
                                                                item.start,
                                                            )
                                                                .setLocale(lang)
                                                                .toLocaleString(
                                                                    DateTime.TIME_SIMPLE,
                                                                )}
                                                        </span>
                                                        <span
                                                            className={cn(
                                                                'truncate',
                                                                (item.status ===
                                                                    'cancelled' ||
                                                                    item.done) &&
                                                                    'line-through',
                                                            )}
                                                        >
                                                            {item.title}
                                                        </span>
                                                    </>
                                                );
                                                const classes = cn(
                                                    'flex',
                                                    'gap-1',
                                                    'items-center',
                                                    'min-w-0',
                                                    'px-1',
                                                    'rounded-sm',
                                                    'select-none',
                                                    'text-left',
                                                    'text-xs',

                                                    item.answer ===
                                                        'needs_action' &&
                                                        'italic',
                                                    item.answer ===
                                                        'declined' &&
                                                        'line-through',
                                                    item.answer ===
                                                        'declined' &&
                                                        'opacity-50',
                                                    item.highlighted &&
                                                        'animate-pulse',
                                                    item.highlighted &&
                                                        'ring-2',
                                                    item.highlighted &&
                                                        'ring-primary',
                                                );
                                                return item.onOpen ? (
                                                    <CalendarItemMenu
                                                        actions={item.actions}
                                                        key={item.key}
                                                    >
                                                        <button
                                                            className={cn(
                                                                classes,
                                                                'hover:bg-accent',
                                                            )}
                                                            title={item.title}
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                item.onOpen?.(
                                                                    e.currentTarget,
                                                                );
                                                            }}
                                                        >
                                                            {label}
                                                        </button>
                                                    </CalendarItemMenu>
                                                ) : (
                                                    <div
                                                        className={classes}
                                                        key={item.key}
                                                        title={item.title}
                                                    >
                                                        {label}
                                                    </div>
                                                );
                                            })}
                                        {hidden > 0 && (
                                            <button
                                                className={cn(
                                                    'hover:underline',
                                                    'px-1',
                                                    'self-start',
                                                    'text-muted-foreground',
                                                    'text-xs',
                                                )}
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    onDay?.(day);
                                                }}
                                            >
                                                {__n(
                                                    '+%d more',
                                                    '+%d more',
                                                    hidden,
                                                    hidden,
                                                )}
                                            </button>
                                        )}
                                    </div>
                                );
                            })}
                            {/* The all-day bars, across the week. */}
                            <div
                                className={cn(
                                    'absolute',
                                    'gap-0.5',
                                    'grid',
                                    'grid-cols-7',
                                    'inset-x-0',
                                    'pointer-events-none',
                                    'top-8',
                                )}
                                style={{ gridAutoRows: '1.25rem' }}
                            >
                                {spans.map((s) => {
                                    const item = s.item as ICalendarItem;
                                    const style = {
                                        ...itemStyle(item),
                                        gridColumn: `${s.start + 1} / span ${s.span}`,
                                        gridRow: s.row + 1,
                                    };
                                    const classes = cn(
                                        'border-l-4',
                                        'mx-1',
                                        'overflow-hidden',
                                        'pointer-events-auto',
                                        'px-1.5',
                                        'rounded-sm',
                                        'select-none',
                                        'text-left',
                                        'text-xs',
                                        'truncate',

                                        s.continues.before && 'rounded-l-none',
                                        s.continues.after && 'rounded-r-none',
                                        (item.status === 'cancelled' ||
                                            item.done) &&
                                            'line-through',
                                        item.answer === 'needs_action' &&
                                            'italic',
                                        item.answer === 'declined' &&
                                            'line-through',
                                        item.answer === 'declined' &&
                                            'opacity-50',
                                        item.highlighted && 'animate-pulse',
                                        item.highlighted && 'ring-2',
                                        item.highlighted && 'ring-primary',
                                    );
                                    return item.onOpen ? (
                                        <CalendarItemMenu
                                            actions={item.actions}
                                            key={item.key}
                                        >
                                            <button
                                                className={classes}
                                                style={style}
                                                title={item.title}
                                                type="button"
                                                onClick={(e) => {
                                                    // Not the day's click too
                                                    // (a new event there).
                                                    e.stopPropagation();
                                                    item.onOpen?.(
                                                        e.currentTarget,
                                                    );
                                                }}
                                            >
                                                {item.title}
                                            </button>
                                        </CalendarItemMenu>
                                    ) : (
                                        <div
                                            className={classes}
                                            key={item.key}
                                            style={style}
                                            title={item.title}
                                        >
                                            {item.title}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
