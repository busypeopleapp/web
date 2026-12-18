import { Link } from 'react-router';

import { eventPath } from '@busypeople/app/pages/workspace/calendar/paths';
import type { IUpcoming } from '@busypeople/app/pages/workspace/calendar/use-upcoming';
import type {
    CalendarsCalendarOutput as Calendar,
    CalendarsOccurrenceOutput as Occurrence,
} from '@busypeople/server/client/api';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { DateTime } from 'luxon';

const colorOf = (c: Calendar) => c.pref_color || c.color || undefined;

/**
 * Events to come, each a link to it in its week: its title (italic while
 * an invitation waits; declined ones aren't listed), its day and hours, and its
 * calendar's name when `nameOf` is given (several calendars).
 */
export function NextEventsList({
    nameOf,
    next,
    onOpen,
    titleOf,
}: {
    nameOf?: (calendar: Calendar) => string;
    next: IUpcoming[];
    /** A click on one: shown next to it (else, the link to its week). */
    onOpen?: (upcoming: IUpcoming, anchor: HTMLElement) => void;
    titleOf: (o: Occurrence) => string;
}) {
    const { __, locale } = useI18N();
    const lang = locale.luxonCode;

    // An occurrence's day and hours, all-day ones by date.
    const when = (o: Occurrence) => {
        const start = DateTime.fromISO(o.start, {
            zone: o.all_day ? 'utc' : undefined,
        }).setLocale(lang);
        const day = start.toLocaleString({
            day: 'numeric',
            month: 'short',
            weekday: 'short',
        });
        if (o.all_day) return { day, hours: __('All day'), start };
        const end = DateTime.fromISO(o.end).setLocale(lang);
        return {
            day,
            hours: `${start.toLocaleString(DateTime.TIME_SIMPLE)} – ${end.toLocaleString(DateTime.TIME_SIMPLE)}`,
            start,
        };
    };

    return (
        <ul className={cn('flex', 'flex-col', 'gap-1')} data-slot="next-events">
            {next.map(({ calendar, o }) => {
                const w = when(o);
                const color = colorOf(calendar);
                return (
                    <li key={`${calendar.id}|${o.event}|${o.start}`}>
                        <Link
                            className={cn(
                                'flex',
                                'gap-3',
                                'hover:bg-muted',
                                'items-center',
                                'px-2',
                                'py-1.5',
                                'rounded-md',
                                'text-sm',
                            )}
                            to={eventPath(calendar.id, o.event, w.start)}
                            onClick={(e) => {
                                // A plain click: its popover (a new tab, or
                                // without `onOpen`: the link).
                                if (
                                    !onOpen ||
                                    e.metaKey ||
                                    e.ctrlKey ||
                                    e.shiftKey ||
                                    e.button !== 0
                                ) {
                                    return;
                                }
                                e.preventDefault();
                                onOpen({ calendar, o }, e.currentTarget);
                            }}
                        >
                            <span
                                aria-hidden
                                className={cn(
                                    'bg-primary',
                                    'h-8',
                                    'rounded-full',
                                    'shrink-0',
                                    'w-1',
                                )}
                                style={
                                    color ? { background: color } : undefined
                                }
                            />
                            <span className={cn('flex', 'flex-col', 'min-w-0')}>
                                <span
                                    className={cn(
                                        'font-medium',
                                        'truncate',

                                        o.invitation &&
                                            o.answer === 'needs_action' &&
                                            'italic',
                                    )}
                                >
                                    {titleOf(o)}
                                </span>
                                <span
                                    className={cn(
                                        'text-muted-foreground',
                                        'text-xs',
                                        'truncate',
                                    )}
                                >
                                    {nameOf
                                        ? __(
                                              '%s · %s · %s',
                                              w.day,
                                              w.hours,
                                              nameOf(calendar),
                                          )
                                        : __('%s · %s', w.day, w.hours)}
                                </span>
                            </span>
                        </Link>
                    </li>
                );
            })}
        </ul>
    );
}
