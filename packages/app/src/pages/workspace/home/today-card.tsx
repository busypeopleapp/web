import * as React from 'react';
import { Link } from 'react-router';

import { useMyTasks } from '@busypeople/app/pages/workspace/home/use-my-tasks';
import { taskShortPath } from '@busypeople/app/pages/workspace/projects/project-tab';
import { compareStarts } from '@busypeople/lib/calendars/order';
import { describeError } from '@busypeople/lib/error/describe';
import type { CalendarsOccurrenceOutput } from '@busypeople/server/client/api';
import {
    Card,
    CardAction,
    CardContent,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useTimeZone from '@busypeople/ui/hooks/auth/use-time-zone';
import useCalendars from '@busypeople/ui/hooks/calendars/use';
import useCalendarEvents from '@busypeople/ui/hooks/calendars/use-calendar-events';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import {
    useMemberDisplayName,
    useMembers,
} from '@busypeople/ui/hooks/members/use-member';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import {
    type ICalendarItem,
    itemStyle,
} from '@busypeople/ui/lib/calendar-items';
import { cn } from '@busypeople/ui/lib/utils';

import { DateTime } from 'luxon';
import { toast } from 'sonner';

/** How often the "now" line moves (ms). */
const TICK_MS = 60_000;

type Answer = 'accepted' | 'declined' | 'tentative';

/** A row of the day: an event of one of the user's calendars, or a task due. */
type Item =
    | {
          color: string;
          kind: 'event';
          name: string;
          o: CalendarsOccurrenceOutput;
      }
    | {
          kind: 'task';
          number: number;
          project: string;
          title: string;
      };

/** A place that's a web address: a call. */
function isLink(place: string): boolean {
    return /^https?:\/\//i.test(place.trim());
}

/**
 * The user's day, hour by hour: their calendars' events (an invitation
 * not answered yet dashed, to answer right there), a line at the current
 * time, then what lasts all day and the tasks due today.
 */
export function TodayCard() {
    const { __, __n, __p, locale } = useI18N();
    const zone = useTimeZone();
    const { calendars: api, workspaces } = useAPI();
    const { workspace } = useWorkspace();
    // A read-only workspace: invitations shown, not answered here.
    const { readOnly } = useWorkspaceState();
    const { calendars, enabled } = useCalendars();
    const { user } = useAuth();
    const { getLogger } = useLogger();
    const displayName = useMemberDisplayName();
    const tasks = useMyTasks();
    const [day] = React.useState(() =>
        DateTime.now().setZone(zone).startOf('day'),
    );
    const [now, setNow] = React.useState(() => Date.now());
    React.useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), TICK_MS);
        return () => clearInterval(timer);
    }, []);
    const [sending, setSending] = React.useState<null | string>(null);

    const mine = enabled
        ? calendars.filter((c) => c.kind === 'personal' && c.owner === user?.id)
        : [];
    const events = useCalendarEvents(
        mine.map((c) => c.id),
        day.toUTC().toISO()!,
        day.plus({ days: 1 }).toUTC().toISO()!,
    );
    const occurrences = mine
        .flatMap((c) =>
            (events.byCalendar.get(c.id) ?? []).map((o): Item => ({
                color: c.pref_color || c.color || '',
                kind: 'event',
                name: c.name ?? '',
                o,
            })),
        )
        .filter(
            (i) =>
                i.kind === 'event' &&
                !(i.o.invitation && i.o.answer === 'declined'),
        );
    const timed = occurrences
        .filter((i) => i.kind === 'event' && !i.o.all_day)
        .sort((a, b) =>
            a.kind === 'event' && b.kind === 'event'
                ? compareStarts(a.o, b.o)
                : 0,
        );
    const allDay: Item[] = [
        ...occurrences.filter((i) => i.kind === 'event' && i.o.all_day),
        ...(tasks.data?.list ?? [])
            // Its day in the user's zone, not the one written in UTC.
            .filter(
                (t) =>
                    !!t.due_date &&
                    DateTime.fromISO(t.due_date)
                        .setZone(zone)
                        .hasSame(day, 'day'),
            )
            .map((t): Item => ({
                kind: 'task',
                number: t.number,
                project: t.project.name,
                title: t.name,
            })),
    ];
    // Who invited the user, for the invitations not answered.
    const organizers = useMembers(
        workspaces,
        workspace?.id,
        occurrences.flatMap((i) =>
            i.kind === 'event' &&
            i.o.invitation &&
            i.o.answer === 'needs_action' &&
            i.o.details?.created_by
                ? [i.o.details.created_by]
                : [],
        ),
    );
    // The line goes before the first event still to start.
    const nowAt = timed.findIndex(
        (i) =>
            i.kind === 'event' &&
            DateTime.fromISO(i.o.start) > DateTime.fromMillis(now),
    );

    const answer = async (event: string, value: Answer) => {
        if (!workspace) return;
        setSending(event);
        try {
            await api.calendarsEventsIdAnswerPut(workspace.id, event, {
                answer: value,
            });
            events.refresh();
        } catch (err) {
            getLogger('@busypeople/app/pages/workspace/home:today').debug(
                'an answer failed',
                describeError(err),
            );
            toast.error(__('The answer could not be sent.'));
        } finally {
            setSending(null);
        }
    };

    const time = (iso: string) =>
        DateTime.fromISO(iso)
            .setZone(zone)
            .setLocale(locale.luxonCode)
            .toLocaleString(DateTime.TIME_SIMPLE);
    const duration = (o: CalendarsOccurrenceOutput) => {
        const minutes = Math.round(
            DateTime.fromISO(o.end).diff(DateTime.fromISO(o.start), 'minutes')
                .minutes,
        );
        if (minutes <= 0) return '';
        if (minutes < 60) return __('%d min', minutes);
        if (minutes % 60 === 0) {
            return __n('%d hour', '%d hours', minutes / 60, minutes / 60);
        }
        return __('%d h %d min', Math.floor(minutes / 60), minutes % 60);
    };

    const eventCount = occurrences.length;
    const loading =
        (events.loading && !occurrences.length) ||
        (tasks.loading && !tasks.data);
    const rows = [...timed, ...allDay];

    const renderItem = (item: Item, index: number) => {
        const label =
            item.kind === 'task' || item.o.all_day
                ? __p('today-card', 'all day')
                : time(item.o.start);
        let block: React.ReactNode;
        if (item.kind === 'task') {
            block = (
                <Link
                    className={cn(
                        'bg-muted/60',
                        'block',
                        'border-l-[3px]',
                        'border-muted-foreground/50',
                        'hover:bg-muted',
                        'px-3',
                        'py-2',
                        'rounded-md',
                    )}
                    to={taskShortPath(item.number)}
                >
                    <span
                        className={cn(
                            'block',
                            'font-medium',
                            'text-sm',
                            'truncate',
                        )}
                    >
                        #{item.number} {item.title}
                    </span>
                    <span
                        className={cn(
                            'block',
                            'text-muted-foreground',
                            'text-xs',
                            'truncate',
                        )}
                    >
                        {__('Due today')} · {item.project}
                    </span>
                </Link>
            );
        } else {
            const o = item.o;
            const title = o.details?.masked
                ? __('Private event')
                : o.details?.title || __('(No title)');
            const pending =
                !readOnly && !!o.invitation && o.answer === 'needs_action';
            const place = o.details?.location?.trim();
            const href = `/calendar/${o.calendar}/events/${o.event}`;
            const organizer = o.details?.created_by
                ? organizers[o.details.created_by]
                : null;
            // As the calendar shows it: tinted, edged, an invitation dashed,
            // a maybe striped.
            const style = itemStyle({
                all_day: o.all_day,
                answer: o.answer as ICalendarItem['answer'],
                color: item.color || undefined,
                end: o.end,
                key: o.event,
                kind: 'event',
                start: o.start,
                title,
            });
            const frame = cn(
                'block',
                'border-l-[3px]',
                'px-3',
                'py-2',
                'rounded-md',

                !pending && 'hover:brightness-95',
            );
            const titleLine = (
                <span
                    className={cn(
                        'block',
                        'font-medium',
                        'text-sm',
                        'truncate',
                    )}
                >
                    {title}
                </span>
            );
            block = pending ? (
                // Answered right here: buttons, so not inside a link.
                <div className={frame} data-pending style={style}>
                    <Link className={cn('hover:underline')} to={href}>
                        {titleLine}
                    </Link>
                    <span
                        className={cn(
                            'flex',
                            'flex-wrap',
                            'gap-x-1',
                            'text-muted-foreground',
                            'text-xs',
                        )}
                    >
                        {organizer && (
                            <span>
                                {__('Invited by %s', displayName(organizer))} ·
                            </span>
                        )}
                        {(
                            [
                                ['accepted', __('Accept')],
                                ['tentative', __('Maybe')],
                                ['declined', __('Decline')],
                            ] as const
                        ).map(([value, text], i) => (
                            <React.Fragment key={value}>
                                {i > 0 && <span aria-hidden>·</span>}
                                <button
                                    className={cn(
                                        'disabled:opacity-50',
                                        'hover:text-foreground',
                                        'hover:underline',
                                    )}
                                    disabled={sending === o.event}
                                    type="button"
                                    onClick={() => void answer(o.event, value)}
                                >
                                    {text}
                                </button>
                            </React.Fragment>
                        ))}
                    </span>
                </div>
            ) : (
                <Link className={frame} style={style} to={href}>
                    {titleLine}
                    <span
                        className={cn(
                            'block',
                            'text-muted-foreground',
                            'text-xs',
                            'truncate',
                        )}
                    >
                        {[
                            place
                                ? isLink(place)
                                    ? __('Videoconference')
                                    : place
                                : item.name,
                            o.all_day ? '' : duration(o),
                        ]
                            .filter(Boolean)
                            .join(' · ')}
                    </span>
                </Link>
            );
        }
        return (
            <React.Fragment
                key={
                    item.kind === 'task'
                        ? `t${item.number}`
                        : `${item.o.event}:${item.o.start}`
                }
            >
                {index === nowAt && <NowLine />}
                <li className={cn('contents')}>
                    <span
                        className={cn(
                            'pt-2',
                            'tabular-nums',
                            'text-muted-foreground',
                            'text-sm',
                            // "11:00 AM" on one line.
                            'whitespace-nowrap',
                        )}
                    >
                        {label}
                    </span>
                    <div className={cn('min-w-0')}>{block}</div>
                </li>
                {/* All past: the line after the last one. */}
                {item.kind === 'event' &&
                    nowAt === -1 &&
                    timed.length > 0 &&
                    index === timed.length - 1 && <NowLine />}
            </React.Fragment>
        );
    };

    return (
        <Card className={cn('gap-3', 'min-w-0')} data-slot="today-card">
            <CardHeader>
                <CardTitle className={cn('text-base')}>
                    <Link className={cn('hover:underline')} to="/calendar">
                        {__('Today')}
                    </Link>
                </CardTitle>
                {eventCount > 0 && (
                    <CardAction
                        className={cn('text-muted-foreground', 'text-xs')}
                    >
                        {__n('%d event', '%d events', eventCount, eventCount)}
                    </CardAction>
                )}
            </CardHeader>
            <CardContent>
                {loading ? (
                    <div className={cn('flex', 'flex-col', 'gap-2')}>
                        <Skeleton className={cn('h-10')} />
                        <Skeleton className={cn('h-10')} />
                    </div>
                ) : !rows.length ? (
                    <p className={cn('text-muted-foreground', 'text-sm')}>
                        {__('Nothing in your calendar today.')}
                    </p>
                ) : (
                    <ol
                        className={cn(
                            'gap-x-3',
                            'gap-y-2',
                            'grid',
                            'grid-cols-[auto_1fr]',
                        )}
                    >
                        {rows.map(renderItem)}
                    </ol>
                )}
            </CardContent>
        </Card>
    );
}

/** Where the day is now, across the card. */
function NowLine() {
    const { __ } = useI18N();
    return (
        <li
            aria-label={__('Now')}
            className={cn('bg-red-500', 'col-span-2', 'h-0.5', 'rounded-full')}
            data-slot="today-now"
        />
    );
}
