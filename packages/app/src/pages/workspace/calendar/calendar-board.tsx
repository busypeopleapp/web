import * as React from 'react';
import { useNavigate, useSearchParams } from 'react-router';

import {
    EventDialog,
    type EventTarget,
} from '@busypeople/app/pages/workspace/calendar/event-dialog';
import {
    EventPopover,
    type IEventPeek,
} from '@busypeople/app/pages/workspace/calendar/event-popover';
import {
    loadShowDeclined,
    loadView,
    loadZoom,
    saveShowDeclined,
    saveView,
    saveZoom,
} from '@busypeople/app/pages/workspace/calendar/shown-projects';
import { UpcomingAside } from '@busypeople/app/pages/workspace/calendar/upcoming-aside';
import { useCalendarNames } from '@busypeople/app/pages/workspace/calendar/use-calendar-names';
import { useDeleteEvent } from '@busypeople/app/pages/workspace/calendar/use-delete-event';
import { useRescheduleEvent } from '@busypeople/app/pages/workspace/calendar/use-reschedule-event';
import {
    projectPath,
    taskShortPath,
} from '@busypeople/app/pages/workspace/projects/project-tab';
import {
    answersFor,
    eventLink,
    guestCounts,
} from '@busypeople/lib/calendars/event-info';
import { allDayDates, wholeDay } from '@busypeople/lib/calendars/layout';
import {
    NEW_EVENT_KEYS,
    readNewEvent,
} from '@busypeople/lib/calendars/new-event';
import {
    type CalendarView,
    midWeek,
    shiftAnchor,
    viewRange,
    weekStart,
} from '@busypeople/lib/calendars/range';
import { stepZoom } from '@busypeople/lib/calendars/zoom';
import { offHoursOf, workedSpanOf } from '@busypeople/lib/work-hours/schedule';
import type {
    CalendarsCalendarOutput as Calendar,
    CalendarsOccurrenceOutput as Occurrence,
} from '@busypeople/server/client/api';
import { Button } from '@busypeople/ui/components/button';
import { CalendarMiniMonth } from '@busypeople/ui/components/calendar-mini-month';
import { CalendarMonthView } from '@busypeople/ui/components/calendar-month-view';
import { CalendarWeekView } from '@busypeople/ui/components/calendar-week-view';
import { SprintPopover } from '@busypeople/ui/components/sprint-popover';
import { Tabs, TabsList, TabsTrigger } from '@busypeople/ui/components/tabs';
import { TaskPopover } from '@busypeople/ui/components/task-popover';
import useCalendarEvents from '@busypeople/ui/hooks/calendars/use-calendar-events';
import useProjectEvents from '@busypeople/ui/hooks/calendars/use-project-events';
import useCallableBots from '@busypeople/ui/hooks/calls/use-callable-bots';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkHours from '@busypeople/ui/hooks/work-hours/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import type { ICalendarItem } from '@busypeople/ui/lib/calendar-items';
import { cn } from '@busypeople/ui/lib/utils';

import {
    ChevronLeft,
    ChevronRight,
    Eye,
    EyeOff,
    Plus,
    Shrink,
    ZoomIn,
    ZoomOut,
} from 'lucide-react';
import { DateTime } from 'luxon';

/** Sprints' colour, set apart from tasks' and milestones'. */
const SPRINT_COLOR = '#0d9488';

/** A project shown, for its items' links. */
export interface ICalendarProject {
    id: string;
    slug: string;
}

interface ICalendarBoardProps {
    /** The calendars shown (visible ones), with their permissions. */
    calendars: Calendar[];
    /** The calendar new events go to, when the user may edit it. */
    defaultCalendar?: string;
    /** Every calendar of the user, to pick a new event's. */
    editable?: Calendar[];
    /** An event opened from a link: its occurrences pulse. */
    highlight?: string;
    /** An event opened from a link: its dialog opens when an invitation. */
    linked?: string;
    /**
     * Moving to another view or day, for a page keeping them in its path;
     * without it, they are kept in the query (`?view&date`).
     */
    onNavigate?: (view: CalendarView, date: DateTime) => void;
    /** The view and day shown, with `onNavigate`. */
    position?: { anchor: DateTime; view: CalendarView };
    /** Projects whose items show, read-only. */
    projects: ICalendarProject[];
}

/**
 * A calendar: a day, week or month of events from the calendars given and
 * items from the projects given, with a toolbar (today, before, after,
 * the view), a small month to jump to a day, and creating and opening
 * events where the calendars allow. The view and day are in the URL; the
 * view is remembered on this browser.
 */
export function CalendarBoard({
    calendars,
    defaultCalendar,
    editable = calendars,
    highlight,
    linked,
    onNavigate,
    position,
    projects,
}: ICalendarBoardProps) {
    const { __, __p, locale } = useI18N();
    const lang = locale.luxonCode;
    const navigate = useNavigate();
    const workHours = useWorkHours();
    // A read-only workspace: nothing created, changed, moved or answered.
    const { readOnly } = useWorkspaceState();
    const [params, setParams] = useSearchParams();
    const first = weekStart(locale.code);

    const view =
        position?.view ??
        ((): CalendarView => {
            const v = params.get('view');
            return v === 'day' || v === 'week' || v === 'month'
                ? v
                : loadView();
        })();
    const anchor = (
        position?.anchor ??
        (() => {
            const d = DateTime.fromISO(params.get('date') ?? '');
            return d.isValid ? d : DateTime.now();
        })()
    ).startOf('day');
    const go = (next: { date?: DateTime; view?: CalendarView }) => {
        if (onNavigate) {
            if (next.view) saveView(next.view);
            onNavigate(next.view ?? view, next.date ?? anchor);
            return;
        }
        setParams(
            (p) => {
                if (next.view) {
                    p.set('view', next.view);
                    saveView(next.view);
                }
                if (next.date) p.set('date', next.date.toISODate()!);
                return p;
            },
            { replace: true },
        );
    };

    const range = viewRange(view, anchor, first);
    // The zoom chosen, or fitting the working hours of the days shown (the
    // workspace's default ones when none of them is worked).
    const [zoom, setZoom] = React.useState<null | number>(() => loadZoom());
    const [shownHour, setShownHour] = React.useState<null | number>(null);
    const zoomTo = (next: null | number) => {
        setZoom(next);
        saveZoom(next);
    };
    const fit = workedSpanOf(workHours.hours, range.days) ?? undefined;
    const zoomIn = shownHour === null ? null : stepZoom(shownHour, 'in');
    const zoomOut = shownHour === null ? null : stepZoom(shownHour, 'out');
    const from = range.from.toUTC().toISO()!;
    const to = range.to.toUTC().toISO()!;
    const ids = calendars.map((c) => c.id);
    const events = useCalendarEvents(ids, from, to);
    const deleting = useDeleteEvent(events.refresh);
    // The bots invited to events: not people, so in no count.
    const { bots } = useCallableBots();
    const isBot = (id: string) => !!bots?.some((b) => b.user_id === id);
    const rescheduling = useRescheduleEvent(
        events.refresh,
        events.byCalendar,
        isBot,
    );
    const projectItems = useProjectEvents(
        projects.map((p) => p.id),
        from,
        to,
    );
    const [target, setTarget] = React.useState<EventTarget | null>(null);
    // An event clicked: its popover; Edit (or Open) then shows its dialog.
    const [peek, setPeek] = React.useState<IEventPeek | null>(null);
    // A sprint's popup, next to it clicked.
    const [sprintPeek, setSprintPeek] = React.useState<null | {
        anchor: HTMLElement;
        name: string;
        number: number;
        project: string;
        tasksHref: string;
    }>(null);
    // A task's popup, next to its due date clicked.
    const [taskPeek, setTaskPeek] = React.useState<null | {
        anchor: HTMLElement;
        href: string;
        number: number;
    }>(null);
    const { nameOf: calendarName } = useCalendarNames(calendars);
    /** An occurrence's popover, pointing at `anchor`. */
    const peekOf = (
        calendar: Calendar,
        o: Occurrence,
        anchor: HTMLElement,
    ): IEventPeek => ({
        anchor,
        calendar,
        calendarName: calendarName(calendar),
        // An invitation: on the event's own calendar, answered, not changed.
        canEdit:
            !readOnly &&
            !o.invitation &&
            !o.details?.masked &&
            calendar.can_edit,
        occurrence: o,
        title: !o.details
            ? __('Busy')
            : o.details.masked
              ? __('Private event')
              : o.details.title || __('(No title)'),
    });
    const [showDeclined, setShowDeclined] = React.useState(loadShowDeclined);
    const hasDeclined = [...events.byCalendar.values()].some((list) =>
        list.some((o) => o.invitation && o.answer === 'declined'),
    );
    // A linked invitation's dialog opens once, to answer it.
    const openedLink = React.useRef<string | undefined>(undefined);
    React.useEffect(() => {
        if (!linked || openedLink.current === linked) return;
        for (const list of events.byCalendar.values()) {
            const o = list.find((x) => x.event === linked && x.invitation);
            if (o) {
                openedLink.current = linked;
                setTarget({
                    calendar: o.calendar,
                    kind: 'open',
                    occurrence: o,
                });
                return;
            }
        }
    }, [events.byCalendar, linked]);
    // On a calendar: only when it can be written to.
    const canCreate =
        !readOnly &&
        (defaultCalendar
            ? !!calendars.find((c) => c.id === defaultCalendar)?.can_edit
            : editable.some((c) => c.can_edit));

    const items: ICalendarItem[] = [
        ...calendars.flatMap((calendar) =>
            (events.byCalendar.get(calendar.id) ?? [])
                .filter(
                    (o) =>
                        showDeclined ||
                        !o.invitation ||
                        o.answer !== 'declined',
                )
                .map((o): ICalendarItem => {
                    const color =
                        calendar.pref_color || calendar.color || undefined;
                    const key = `${calendar.id}|${o.event}|${o.recurrence_id ?? ''}|${o.start}`;
                    // No details: someone's busy time, not to open.
                    if (!o.details) {
                        return {
                            all_day: o.all_day,
                            end: o.end,
                            key,
                            kind: 'busy',
                            start: o.start,
                            title: __('Busy'),
                        };
                    }
                    const { canEdit, title } = peekOf(
                        calendar,
                        o,
                        document.body,
                    );
                    const open = () =>
                        setTarget({
                            calendar: o.invitation ? o.calendar : calendar.id,
                            kind: 'open',
                            occurrence: o,
                        });
                    const see = (anchor: HTMLElement) =>
                        setPeek(peekOf(calendar, o, anchor));
                    // Being moved: shown where it goes.
                    const placed = rescheduling.placed(o);
                    const guests = guestCounts([
                        ...answersFor(
                            o.details.attendees?.filter((a) => !isBot(a.user)),
                            o.details.occurrence_answers,
                            o.recurrence_id ?? o.start,
                        ),
                        ...(o.details.external_attendees ?? []),
                    ]);
                    return {
                        actions: [
                            { label: __('See'), onSelect: see },
                            ...(canEdit
                                ? [
                                      { label: __('Edit'), onSelect: open },
                                      {
                                          destructive: true,
                                          label: __('Delete'),
                                          onSelect: () =>
                                              deleting.ask(o, title),
                                      },
                                  ]
                                : [
                                      {
                                          label:
                                              o.invitation && !readOnly
                                                  ? __('Answer')
                                                  : __('Open'),
                                          onSelect: open,
                                      },
                                  ]),
                        ],
                        all_day: o.all_day,
                        answer: o.invitation
                            ? (o.answer as ICalendarItem['answer'])
                            : undefined,
                        color,
                        end: placed?.end ?? o.end,
                        guests:
                            guests.yes + guests.maybe > 0 ? guests : undefined,
                        highlighted: !!highlight && o.event === highlight,
                        key,
                        kind: 'event',
                        link:
                            eventLink(
                                o.details.location,
                                o.details.description,
                            ) ?? undefined,
                        location: o.details.location || undefined,
                        onOpen: see,
                        // Dragged in the day and week views.
                        onReschedule: canEdit
                            ? (start, end) =>
                                  rescheduling.move(calendar, o, start, end)
                            : undefined,
                        start: placed?.start ?? o.start,
                        status: o.status,
                        title,
                    };
                }),
        ),
        ...projects.flatMap((project) =>
            (projectItems.get(project.id) ?? []).map((item): ICalendarItem => {
                const href =
                    item.kind === 'task' && item.number
                        ? taskShortPath(item.number)
                        : item.kind === 'milestone' && item.id
                          ? projectPath(project.slug, `milestones/${item.id}`)
                          : projectPath(project.slug, 'kanban');
                // A due date: that whole day. A sprint: its days.
                const dueDate = item.kind !== 'sprint';
                const times = dueDate
                    ? wholeDay(item.start)
                    : { end: item.end, start: item.start };
                const { first, last } = allDayDates({
                    all_day: true,
                    ...times,
                });
                const sprintDays = [first, last]
                    .map((d) =>
                        DateTime.fromISO(d).setLocale(lang).toFormat('d LLL'),
                    )
                    .join(' – ');
                return {
                    all_day: dueDate || item.all_day,
                    // Sprints apart from due dates, in either theme.
                    color: item.kind === 'sprint' ? SPRINT_COLOR : undefined,
                    done: item.done,
                    end: times.end,
                    key: `${project.id}|${item.kind}|${item.id ?? item.number ?? item.start}`,
                    kind: 'project',
                    // A task or a sprint: its popup; a milestone: its page.
                    onOpen: (anchor) => {
                        if (item.kind === 'task' && item.number) {
                            setTaskPeek({ anchor, href, number: item.number });
                        } else if (item.kind === 'sprint' && item.number) {
                            setSprintPeek({
                                anchor,
                                name: item.title,
                                number: item.number,
                                project: project.id,
                                tasksHref: `${projectPath(project.slug, 'tasks')}?sprint=${item.number}`,
                            });
                        } else {
                            navigate(href);
                        }
                    },
                    start: times.start,
                    title:
                        item.kind === 'task' && item.number
                            ? `#${item.number} ${item.title}`
                            : item.kind === 'sprint'
                              ? `${[
                                    item.number
                                        ? __('Sprint %d', item.number)
                                        : __('Sprint'),
                                    item.title,
                                ]
                                    .filter(Boolean)
                                    .join(' · ')} (${sprintDays})`
                              : `◆ ${item.title}`,
                };
            }),
        ),
    ];

    const title = (() => {
        const d = anchor.setLocale(lang);
        if (view === 'day') return d.toLocaleString(DateTime.DATE_HUGE);
        if (view === 'month') return d.toFormat('LLLL yyyy');
        const last = range.to.minus({ days: 1 }).setLocale(lang);
        return range.from.hasSame(last, 'month')
            ? `${range.from.day} – ${last.toFormat('d LLLL yyyy')}`
            : `${range.from.setLocale(lang).toFormat('d LLL')} – ${last.toFormat('d LLL yyyy')}`;
    })();

    const newEvent = (start: DateTime, allDay: boolean, end?: DateTime) => {
        if (!canCreate) return;
        setTarget({ allDay, end, kind: 'new', start });
    };

    // A link asking for a new event (`/calendar/new`, from someone's next
    // free slot): opened once it can be, its query then dropped.
    const askedNew = params.get('new');
    const askedWith = params.getAll('with').join(',');
    React.useEffect(() => {
        const asked = readNewEvent(params);
        if (!asked || !canCreate) return;
        setTarget({
            allDay: false,
            end: asked.end,
            guests: asked.guests,
            kind: 'new',
            start: asked.start,
        });
        setParams(
            (p) => {
                for (const key of NEW_EVENT_KEYS) p.delete(key);
                return p;
            },
            { replace: true },
        );
        // Read again only when the link asks for another one.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [/* effect dep */ askedNew, /* effect dep */ askedWith, canCreate]);

    return (
        <div className={cn('flex', 'flex-1', 'gap-4', 'min-h-0')}>
            <aside
                className={cn(
                    'flex-col',
                    'gap-6',
                    'hidden',
                    'min-h-0',
                    'overflow-y-auto',
                    'shrink-0',
                    'w-60',
                    'xl:flex',
                )}
            >
                <CalendarMiniMonth
                    first={first}
                    range={range}
                    selected={anchor}
                    onSelect={(d) => go({ date: d })}
                />
                <UpcomingAside
                    calendars={calendars}
                    onOpen={({ calendar, o }, anchor) =>
                        setPeek(peekOf(calendar, o, anchor))
                    }
                />
            </aside>
            <div
                className={cn(
                    'flex',
                    'flex-1',
                    'flex-col',
                    'gap-3',
                    'min-h-0',
                    'min-w-0',
                )}
            >
                <div
                    className={cn('flex', 'flex-wrap', 'gap-2', 'items-center')}
                >
                    <Button
                        size="sm"
                        type="button"
                        variant="outline"
                        onClick={() => go({ date: DateTime.now() })}
                    >
                        {__('Today')}
                    </Button>
                    <div className={cn('flex')}>
                        <Button
                            aria-label={__p('calendar-period', 'Previous')}
                            size="icon-sm"
                            title={__p('calendar-period', 'Previous')}
                            type="button"
                            variant="ghost"
                            onClick={() =>
                                go({ date: shiftAnchor(view, anchor, -1) })
                            }
                        >
                            <ChevronLeft />
                        </Button>
                        <Button
                            aria-label={__p('calendar-period', 'Next')}
                            size="icon-sm"
                            title={__p('calendar-period', 'Next')}
                            type="button"
                            variant="ghost"
                            onClick={() =>
                                go({ date: shiftAnchor(view, anchor, 1) })
                            }
                        >
                            <ChevronRight />
                        </Button>
                    </div>
                    <h2
                        aria-live="polite"
                        className={cn(
                            'first-letter:uppercase',
                            'flex-1',
                            'font-semibold',
                            'min-w-0',
                            'truncate',
                        )}
                    >
                        {title}
                    </h2>
                    {(hasDeclined || !showDeclined) && (
                        <Button
                            aria-pressed={showDeclined}
                            size="sm"
                            title={__('Show declined invitations')}
                            type="button"
                            variant="ghost"
                            onClick={() => {
                                saveShowDeclined(!showDeclined);
                                setShowDeclined(!showDeclined);
                            }}
                        >
                            {showDeclined ? <Eye /> : <EyeOff />}
                            {__p('calendar-toolbar', 'Declined')}
                        </Button>
                    )}
                    {view !== 'month' && (
                        <div
                            className={cn('flex', 'items-center')}
                            data-slot="calendar-zoom"
                        >
                            <Button
                                aria-label={__('Zoom out')}
                                disabled={zoomOut === null}
                                size="icon"
                                title={__('Zoom out')}
                                type="button"
                                variant="ghost"
                                onClick={() => zoomTo(zoomOut)}
                            >
                                <ZoomOut />
                            </Button>
                            <Button
                                aria-label={__('Zoom in')}
                                disabled={zoomIn === null}
                                size="icon"
                                title={__('Zoom in')}
                                type="button"
                                variant="ghost"
                                onClick={() => zoomTo(zoomIn)}
                            >
                                <ZoomIn />
                            </Button>
                            {zoom !== null && (
                                <Button
                                    aria-label={__('Fit the working hours')}
                                    size="icon"
                                    title={__('Fit the working hours')}
                                    type="button"
                                    variant="ghost"
                                    onClick={() => zoomTo(null)}
                                >
                                    <Shrink />
                                </Button>
                            )}
                        </div>
                    )}
                    <Tabs
                        value={view}
                        onValueChange={(v) => {
                            const next = v as CalendarView;
                            // A week's path keeps only its ISO week (a
                            // Monday): its month is the one holding most of
                            // it, whatever day it starts on.
                            go({
                                date:
                                    view === 'week' && next === 'month'
                                        ? midWeek(anchor, first)
                                        : undefined,
                                view: next,
                            });
                        }}
                    >
                        <TabsList>
                            <TabsTrigger value="day">{__('Day')}</TabsTrigger>
                            <TabsTrigger value="week">{__('Week')}</TabsTrigger>
                            <TabsTrigger value="month">
                                {__('Month')}
                            </TabsTrigger>
                        </TabsList>
                    </Tabs>
                    {canCreate && (
                        <Button
                            size="sm"
                            type="button"
                            onClick={() =>
                                newEvent(
                                    anchor.set({
                                        hour: DateTime.now().hour + 1,
                                    }),
                                    false,
                                )
                            }
                        >
                            <Plus />
                            {__('New event')}
                        </Button>
                    )}
                </div>
                {view === 'month' ? (
                    <CalendarMonthView
                        days={range.days}
                        items={items}
                        month={anchor}
                        onCreate={
                            canCreate
                                ? (day) => newEvent(day.set({ hour: 9 }), false)
                                : undefined
                        }
                        onDay={(day) => go({ date: day, view: 'day' })}
                    />
                ) : (
                    <CalendarWeekView
                        days={range.days}
                        fit={fit}
                        hourHeight={zoom ?? undefined}
                        items={items}
                        offHours={(day) => offHoursOf(workHours.hours, day)}
                        offHoursBlocked={workHours.applies.calendar}
                        onCreate={canCreate ? newEvent : undefined}
                        onDay={
                            view === 'week'
                                ? (day) => go({ date: day, view: 'day' })
                                : undefined
                        }
                        onHourHeight={setShownHour}
                    />
                )}
            </div>
            {sprintPeek && (
                <SprintPopover
                    anchor={sprintPeek.anchor}
                    name={sprintPeek.name}
                    number={sprintPeek.number}
                    open
                    project={sprintPeek.project}
                    tasksHref={sprintPeek.tasksHref}
                    onOpenChange={(open) => !open && setSprintPeek(null)}
                />
            )}
            {taskPeek && (
                <TaskPopover
                    anchor={taskPeek.anchor}
                    href={taskPeek.href}
                    number={taskPeek.number}
                    open
                    onOpenChange={(open) => !open && setTaskPeek(null)}
                />
            )}
            <EventPopover
                peek={peek}
                onDelete={(p) => {
                    setPeek(null);
                    deleting.ask(p.occurrence, p.title);
                }}
                onEdit={(p) => {
                    setPeek(null);
                    setTarget({
                        calendar: p.occurrence.invitation
                            ? p.occurrence.calendar
                            : p.calendar.id,
                        kind: 'open',
                        occurrence: p.occurrence,
                    });
                }}
                onOpenChange={(o) => !o && setPeek(null)}
            />
            {deleting.dialogs}
            {rescheduling.dialogs}
            <EventDialog
                calendars={editable}
                defaultCalendar={defaultCalendar}
                target={target}
                onOpenChange={(o) => !o && setTarget(null)}
                onSaved={events.refresh}
            />
        </div>
    );
}
