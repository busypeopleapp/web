import * as React from 'react';
import {
    Link,
    Navigate,
    useNavigate,
    useParams,
    useSearchParams,
} from 'react-router';

import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import { CalendarBoard } from '@busypeople/app/pages/workspace/calendar/calendar-board';
import {
    parsePeriod,
    periodPath,
} from '@busypeople/app/pages/workspace/calendar/paths';
import {
    loadLastCalendar,
    loadView,
    saveLastCalendar,
    useShownProjects,
} from '@busypeople/app/pages/workspace/calendar/shown-projects';
import { useCalendarNames } from '@busypeople/app/pages/workspace/calendar/use-calendar-names';
import { useEventDay } from '@busypeople/app/pages/workspace/calendar/use-event-day';
import { useSubscription } from '@busypeople/app/pages/workspace/calendar/use-subscription';
import { type CalendarView, weekStart } from '@busypeople/lib/calendars/range';
import type {
    CalendarsCalendarOutput as Calendar,
    ProjectsProjectOutput as Project,
} from '@busypeople/server/client/api';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useCalendars from '@busypeople/ui/hooks/calendars/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { CalendarDays, CalendarRange, Home, Lock } from 'lucide-react';
import { DateTime } from 'luxon';

/** How long an event opened from a link pulses. */
const PULSE_MS = 4000;

/**
 * A calendar, with the items of the projects the user turned on in the
 * menu, at the view and day of its path: `/calendar/:id` (the last view,
 * today), `…/days/2026-11-27`, `…/weeks/2026-48`, `…/months/2026-11`, or
 * `…/events/:event` (its week, the event pulsing; `?at=` an occurrence's
 * day). Moving changes the path. `/calendar` opens the calendar last
 * opened, or the calendars' home.
 */
const CalendarPage = () => {
    const { __, __p, locale } = useI18N();
    const { calendarId, unit, value } = useParams();
    const [query] = useSearchParams();
    const navigate = useNavigate();
    const first = weekStart(locale.code);
    const { calendars, enabled, failed, loading } = useCalendars();
    const { ready } = useWorkspaceSettings();
    const { calendars: calendarsAPI, projects: projectsAPI } = useAPI();
    const { workspace } = useWorkspace();
    const { readOnly } = useWorkspaceState();
    const [shown] = useShownProjects();
    const [projects, setProjects] = React.useState<Project[]>([]);
    const listed = calendars.find((c) => c.id === calendarId);
    const subscription = useSubscription();

    // Not in the list (a shared calendar not subscribed to): read on its
    // own, to preview it.
    const [previewed, setPreviewed] = React.useState<{
        calendar: Calendar | null;
        id: string;
    } | null>(null);
    const workspaceId = workspace?.id;
    const toPreview = enabled && !loading && !listed ? calendarId : undefined;
    React.useEffect(() => {
        if (!workspaceId || !toPreview) return;
        let cancelled = false;
        calendarsAPI
            .calendarsIdGet(workspaceId, toPreview)
            .then((res) => {
                if (!cancelled) {
                    setPreviewed({
                        calendar: res.data as Calendar,
                        id: toPreview,
                    });
                }
            })
            .catch(() => {
                if (!cancelled) setPreviewed({ calendar: null, id: toPreview });
            });
        return () => {
            cancelled = true;
        };
    }, [calendarsAPI, toPreview, workspaceId]);
    const calendar =
        listed ??
        (previewed && previewed.id === calendarId
            ? (previewed.calendar ?? undefined)
            : undefined);
    const previewing = !!toPreview && previewed?.id !== toPreview;

    // Where the path says, an event's week, or the last view today.
    const linked = unit === 'events' ? value : undefined;
    const eventDay = useEventDay(calendarId, linked, query.get('at'));
    const period = parsePeriod(unit, value);
    const [today] = React.useState(() => DateTime.now());
    const position: { anchor: DateTime; view: CalendarView } = linked
        ? { anchor: eventDay ?? today, view: 'week' }
        : period
          ? { anchor: period.date, view: period.view }
          : { anchor: today, view: loadView() };
    const [pulsing, setPulsing] = React.useState<string | undefined>();
    React.useEffect(() => {
        if (!linked || !eventDay) return;
        setPulsing(linked);
        const timer = setTimeout(() => setPulsing(undefined), PULSE_MS);
        return () => clearTimeout(timer);
    }, [eventDay, linked]);
    // Opened from the list: `/calendar` opens it again next time.
    const openedId = listed?.id;
    React.useEffect(() => {
        if (workspaceId && openedId) saveLastCalendar(workspaceId, openedId);
    }, [openedId, workspaceId]);
    const { nameOf } = useCalendarNames(calendar ? [calendar] : []);
    const section = __p('navigation', 'Calendar');
    useCompactPage({
        breadcrumb: [
            { href: '/', icon: Home, label: __('Home') },
            ...(calendar
                ? [
                      {
                          href: '/calendar/home',
                          icon: CalendarRange,
                          label: section,
                      },
                      {
                          // As the menu shows it.
                          icon:
                              calendar.access === 'busy' ? Lock : CalendarDays,
                          label: nameOf(calendar),
                      },
                  ]
                : [{ icon: CalendarRange, label: section }]),
        ],
        description: calendar?.description || null,
        title: calendar ? nameOf(calendar) : section,
    });

    // The user's projects, for the items of those turned on.
    React.useEffect(() => {
        if (!workspace || !shown.length) return;
        projectsAPI
            .projectsMyGet(workspace.id)
            .then((res) => setProjects(res.data.list))
            .catch(() => undefined);
    }, [projectsAPI, shown.length, workspace]);

    if (!ready || (enabled && loading && !calendars.length) || previewing) {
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
    // `/calendar`: the calendar last opened, else the home.
    if (!calendarId) {
        const last = workspaceId ? loadLastCalendar(workspaceId) : null;
        return (
            <Navigate
                replace
                to={
                    last && calendars.some((c) => c.id === last)
                        ? `/calendar/${last}`
                        : '/calendar/home'
                }
            />
        );
    }
    if (!calendar) {
        return (
            <Alert>
                <AlertDescription>
                    <p>
                        {__(
                            'This calendar doesn’t exist, or isn’t shared with you.',
                        )}
                    </p>
                    <Link className={cn('underline')} to="/calendar/home">
                        {__('See all calendars')}
                    </Link>
                </AlertDescription>
            </Alert>
        );
    }
    return (
        <div className={cn('flex', 'flex-1', 'flex-col', 'gap-3', 'min-h-0')}>
            {!calendar.subscribed && (
                <Alert data-slot="calendar-not-subscribed">
                    <AlertDescription
                        className={cn(
                            'flex',
                            'flex-wrap',
                            'gap-2',
                            'items-center',
                        )}
                    >
                        <span className={cn('flex-1')}>
                            {__(
                                'You’re not subscribed to this calendar: it isn’t in your list or your calendar apps.',
                            )}
                        </span>
                        {/* A read-only workspace: not subscribed to. */}
                        {!readOnly && (
                            <Button
                                size="sm"
                                type="button"
                                onClick={() =>
                                    void subscription.subscribe(calendar.id)
                                }
                            >
                                {__('Subscribe')}
                            </Button>
                        )}
                    </AlertDescription>
                </Alert>
            )}
            {subscription.error && (
                <Alert variant="destructive">
                    <AlertDescription>{subscription.error}</AlertDescription>
                </Alert>
            )}
            {failed && (
                <Alert variant="destructive">
                    <AlertDescription>
                        {__('The calendars could not be loaded.')}
                    </AlertDescription>
                </Alert>
            )}
            {linked && !eventDay ? (
                <Skeleton className={cn('flex-1', 'w-full')} />
            ) : (
                <CalendarBoard
                    calendars={[calendar]}
                    defaultCalendar={calendar.id}
                    editable={calendars}
                    highlight={pulsing}
                    linked={linked}
                    position={position}
                    projects={projects.filter((p) => shown.includes(p.id))}
                    onNavigate={(view, date) =>
                        void navigate(
                            periodPath(calendar.id, view, date, first),
                        )
                    }
                />
            )}
        </div>
    );
};

export default CalendarPage;
