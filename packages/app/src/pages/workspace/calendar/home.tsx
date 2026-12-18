import * as React from 'react';
import { Link } from 'react-router';

import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import { InvitationsCard } from '@busypeople/app/pages/workspace/calendar/invitations-card';
import { NextEventsList } from '@busypeople/app/pages/workspace/calendar/next-events-list';
import { periodPath } from '@busypeople/app/pages/workspace/calendar/paths';
import { PeriodStatsCard } from '@busypeople/app/pages/workspace/calendar/period-stats-card';
import { loadLastCalendar } from '@busypeople/app/pages/workspace/calendar/shown-projects';
import { useCalendarNames } from '@busypeople/app/pages/workspace/calendar/use-calendar-names';
import { useUpcoming } from '@busypeople/app/pages/workspace/calendar/use-upcoming';
import { startOfWeek, weekStart } from '@busypeople/lib/calendars/range';
import type { CalendarsCalendarOutput as Calendar } from '@busypeople/server/client/api';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useCalendars from '@busypeople/ui/hooks/calendars/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { CalendarDays, CalendarRange, Home, Lock } from 'lucide-react';
import { DateTime } from 'luxon';

/** How many upcoming events the home shows, and how far it looks. */
/** Calendars listed by group before "Show N more". */
const GROUP_FOLDED = 5;

/** A calendar's colour, as the user chose it or as it is. */
const colorOf = (c: Calendar) => c.pref_color || c.color || undefined;

/**
 * The calendars' home (`/calendar/home`): the next events of the user's
 * calendars, their week, month and year in figures, and the calendars to
 * open.
 */
const CalendarHomePage = () => {
    const { __, __n, __p, locale } = useI18N();
    // The groups of calendars shown in full.
    const [unfolded, setUnfolded] = React.useState<ReadonlySet<string>>(
        () => new Set(),
    );
    const lang = locale.luxonCode;
    const { user } = useAuth();
    const { calendars, enabled, failed, loading } = useCalendars();
    const { ready } = useWorkspaceSettings();
    const { workspace } = useWorkspace();
    const { nameOf, ownerName } = useCalendarNames(calendars);
    const section = __p('navigation', 'Calendar');
    useCompactPage({
        breadcrumb: [
            { href: '/', icon: Home, label: __('Home') },
            { icon: CalendarRange, label: section },
        ],
        title: section,
    });

    const {
        loading: eventsLoading,
        next,
        pending,
        refresh,
        titleOf,
    } = useUpcoming(calendars);

    const first = weekStart(locale.code);
    // The periods summed up, fixed while the page is open.
    const [{ month, week, year }] = React.useState(() => {
        const now = DateTime.now();
        return {
            month: now.startOf('month'),
            week: startOfWeek(now, first),
            year: now.startOf('year'),
        };
    });
    // The calendar their links open: the last opened, else the default.
    const last = workspace ? loadLastCalendar(workspace.id) : null;
    const mine = calendars.filter(
        (c) => c.kind === 'personal' && c.owner === user?.id,
    );
    const target =
        calendars.find((c) => c.id === last) ??
        mine.find((c) => c.default) ??
        mine[0];
    const dayName = (from: DateTime, i: number) =>
        from
            .plus({ days: i })
            .setLocale(lang)
            .toLocaleString({ day: 'numeric', month: 'long', weekday: 'long' });
    // The busiest day as a figure: short to fit ("lun. 23 nov.").
    const dayShort = (from: DateTime, i: number) =>
        from.plus({ days: i }).setLocale(lang).toLocaleString({
            day: 'numeric',
            month: 'short',
            weekday: 'short',
        });
    const dayLink = (from: DateTime) =>
        target
            ? (i: number) =>
                  periodPath(target.id, 'day', from.plus({ days: i }), first)
            : undefined;

    if (!ready || (enabled && loading && !calendars.length)) {
        return <Skeleton className={cn('h-96', 'w-full')} />;
    }
    if (!enabled) {
        return (
            <Alert>
                <AlertDescription>
                    {__('Calendars are turned off in this workspace.')}
                </AlertDescription>
            </Alert>
        );
    }

    const groups = [
        {
            items: calendars.filter(
                (c) => c.kind === 'personal' && c.owner === user?.id,
            ),
            title: __p('navigation-calendar', 'My calendars'),
        },
        {
            items: calendars.filter((c) => c.kind === 'shared'),
            title: __p('navigation-calendar', 'Shared'),
        },
        {
            items: calendars.filter(
                (c) => c.kind === 'personal' && c.owner !== user?.id,
            ),
            title: __p('navigation-calendar', 'Other people'),
        },
    ].filter((g) => g.items.length);

    return (
        <div className={cn('flex', 'flex-col', 'gap-6')}>
            {failed && (
                <Alert variant="destructive">
                    <AlertDescription>
                        {__('The calendars could not be loaded.')}
                    </AlertDescription>
                </Alert>
            )}
            {pending.length > 0 && (
                <InvitationsCard invitations={pending} onAnswered={refresh} />
            )}
            <div className={cn('gap-6', 'grid', 'lg:grid-cols-2')}>
                <Card>
                    <CardHeader>
                        <CardTitle>{__('Next events')}</CardTitle>
                    </CardHeader>
                    <CardContent>
                        {eventsLoading && !next.length ? (
                            <Skeleton className={cn('h-40', 'w-full')} />
                        ) : next.length ? (
                            <NextEventsList
                                nameOf={nameOf}
                                next={next}
                                titleOf={titleOf}
                            />
                        ) : (
                            <p
                                className={cn(
                                    'text-muted-foreground',
                                    'text-sm',
                                )}
                            >
                                {__('Nothing in the next 30 days.')}
                            </p>
                        )}
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader>
                        <CardTitle>{__('Calendars')}</CardTitle>
                    </CardHeader>
                    {/* Theirs and the shared ones side by side, others below. */}
                    <CardContent
                        className={cn(
                            'gap-4',
                            'grid',
                            'grid-cols-1',
                            'items-start',
                            'sm:grid-cols-2',
                        )}
                    >
                        {groups.map((group) => (
                            <section
                                className={cn('flex', 'flex-col', 'gap-1')}
                                key={group.title}
                            >
                                <h3
                                    className={cn(
                                        'font-medium',
                                        'px-2',
                                        'text-muted-foreground',
                                        'text-xs',
                                    )}
                                >
                                    {group.title}
                                </h3>
                                <ul className={cn('flex', 'flex-col')}>
                                    {(unfolded.has(group.title)
                                        ? group.items
                                        : group.items.slice(0, GROUP_FOLDED)
                                    ).map((c) => {
                                        const Icon =
                                            c.access === 'busy'
                                                ? Lock
                                                : CalendarDays;
                                        const theirs =
                                            c.kind === 'personal' &&
                                            c.owner !== user?.id;
                                        return (
                                            <li key={c.id}>
                                                <Link
                                                    className={cn(
                                                        'flex',
                                                        'gap-3',
                                                        'hover:bg-muted',
                                                        'items-center',
                                                        'px-2',
                                                        'py-1.5',
                                                        'rounded-md',
                                                    )}
                                                    to={`/calendar/${c.id}`}
                                                >
                                                    <Icon
                                                        className={cn(
                                                            'shrink-0',
                                                            'size-4',
                                                        )}
                                                        style={
                                                            colorOf(c)
                                                                ? {
                                                                      color: colorOf(
                                                                          c,
                                                                      ),
                                                                  }
                                                                : undefined
                                                        }
                                                    />
                                                    <span
                                                        className={cn(
                                                            'flex',
                                                            'flex-col',
                                                            'min-w-0',
                                                        )}
                                                    >
                                                        <span
                                                            className={cn(
                                                                'font-medium',
                                                                'text-sm',
                                                                'truncate',
                                                            )}
                                                        >
                                                            {nameOf(c)}
                                                        </span>
                                                        {(theirs ||
                                                            c.access ===
                                                                'busy') && (
                                                            <span
                                                                className={cn(
                                                                    'text-muted-foreground',
                                                                    'text-xs',
                                                                    'truncate',
                                                                )}
                                                            >
                                                                {theirs &&
                                                                c.access ===
                                                                    'busy'
                                                                    ? __(
                                                                          '%s · busy only',
                                                                          ownerName(
                                                                              c,
                                                                          ),
                                                                      )
                                                                    : theirs
                                                                      ? ownerName(
                                                                            c,
                                                                        )
                                                                      : __(
                                                                            'Busy only',
                                                                        )}
                                                            </span>
                                                        )}
                                                    </span>
                                                </Link>
                                            </li>
                                        );
                                    })}
                                </ul>
                                {group.items.length > GROUP_FOLDED && (
                                    <Button
                                        className={cn('self-start')}
                                        size="sm"
                                        type="button"
                                        variant="ghost"
                                        onClick={() =>
                                            setUnfolded((all) => {
                                                const next = new Set(all);
                                                if (!next.delete(group.title)) {
                                                    next.add(group.title);
                                                }
                                                return next;
                                            })
                                        }
                                    >
                                        {unfolded.has(group.title)
                                            ? __('Show less')
                                            : __n(
                                                  'Show %d more',
                                                  'Show %d more',
                                                  group.items.length -
                                                      GROUP_FOLDED,
                                                  group.items.length -
                                                      GROUP_FOLDED,
                                              )}
                                    </Button>
                                )}
                            </section>
                        ))}
                    </CardContent>
                </Card>
            </div>
            {/* Side by side only when the page (sidebar aside) has room. */}
            <div className={cn('@container')}>
                <div className={cn('@4xl:grid-cols-3', 'gap-6', 'grid')}>
                    <PeriodStatsCard
                        busiestLabel={__('Busiest day')}
                        compact={(i) => dayShort(week, i)}
                        full={(i) => dayName(week, i)}
                        linkOf={dayLink(week)}
                        period="week"
                        short={(i) =>
                            week
                                .plus({ days: i })
                                .setLocale(lang)
                                .toFormat('ccccc')
                        }
                        start={week}
                        title={__('This week')}
                    />
                    <PeriodStatsCard
                        busiestLabel={__('Busiest day')}
                        compact={(i) => dayShort(month, i)}
                        full={(i) => dayName(month, i)}
                        linkOf={dayLink(month)}
                        period="month"
                        short={(i) => (i % 7 === 0 ? String(i + 1) : '')}
                        start={month}
                        title={__('This month')}
                    />
                    <PeriodStatsCard
                        busiestLabel={__('Busiest month')}
                        full={(i) =>
                            year
                                .plus({ months: i })
                                .setLocale(lang)
                                .toFormat('LLLL')
                        }
                        linkOf={
                            target
                                ? (i) =>
                                      periodPath(
                                          target.id,
                                          'month',
                                          year.plus({ months: i }),
                                          first,
                                      )
                                : undefined
                        }
                        period="year"
                        short={(i) =>
                            year
                                .plus({ months: i })
                                .setLocale(lang)
                                .toFormat('LLLLL')
                        }
                        start={year}
                        title={__('This year')}
                    />
                </div>
            </div>
        </div>
    );
};

export default CalendarHomePage;
