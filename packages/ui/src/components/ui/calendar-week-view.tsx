import * as React from 'react';

import { formatLength } from '@busypeople/lib/calendars/event-info';
import { allDaySpans, layoutDay } from '@busypeople/lib/calendars/layout';
import {
    type ISelectionPoint,
    rescheduled,
    type RescheduleMode,
    selectionOf,
    selectionOnDay,
} from '@busypeople/lib/calendars/selection';
import { fitZoom } from '@busypeople/lib/calendars/zoom';
import {
    CalendarItemMenu,
    CalendarItemMore,
} from '@busypeople/ui/components/calendar-item-menu';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import {
    type ICalendarItem,
    itemStyle,
} from '@busypeople/ui/lib/calendar-items';
import { cn } from '@busypeople/ui/lib/utils';

import { Link as LinkIcon, MapPin, Users } from 'lucide-react';
import { DateTime } from 'luxon';

/** The zoom before the grid is measured. */
const DEFAULT_HOUR = 48;
/** How long the hint after a click alone shows. */
const HINT_MS = 2500;
/** The least room the hours get, and the gap kept below them. */
const MIN_ROOM = 240;
const BOTTOM_GAP = 16;
/** Where the grid opens without hours to fit (8:00 to 20:00). */
const DEFAULT_FIT = { end: 20 * 60, start: 8 * 60 };
/** Minutes in a day. */
const DAY = 24 * 60;
/** A selection by dragging snaps to this many minutes. */
const SNAP = 15;
/** Moving less than this many pixels is a click, not a drag. */
const DRAG_PX = 4;

/** A range being selected by dragging, over the days shown. */
interface IDrag {
    from: ISelectionPoint;
    moved: boolean;
    to: ISelectionPoint;
    /** Where the pointer went down, to tell a click from a drag. */
    x: number;
    y: number;
}

/**
 * The day under the pointer, by the columns' places: the pointer stays
 * captured by the column it went down in.
 */
function dayAt(e: React.PointerEvent<HTMLElement>, count: number): number {
    const columns =
        e.currentTarget.parentElement?.querySelectorAll<HTMLElement>(
            '[data-day]',
        );
    if (!columns?.length) return 0;
    for (let i = 0; i < columns.length; i++) {
        const box = columns[i]!.getBoundingClientRect();
        if (e.clientX < box.right) return Math.min(i, count - 1);
    }
    return count - 1;
}

/** The minute of the day under the pointer, snapped down. */
function minuteAt(e: React.PointerEvent<HTMLElement>, hour: number): number {
    const box = e.currentTarget.getBoundingClientRect();
    const minute = ((e.clientY - box.top) / hour) * 60;
    return Math.max(
        0,
        Math.min(24 * 60 - SNAP, Math.floor(minute / SNAP) * SNAP),
    );
}

interface ICalendarWeekViewProps {
    /** The days shown, at local midnight (one for a day view). */
    days: DateTime[];
    /**
     * The hours to show whole, as minutes from midnight (the working
     * hours): without `hourHeight`, the largest zoom fitting them, and the
     * grid opens scrolled to their start. 8:00 to 20:00 by default.
     */
    fit?: { end: number; start: number };
    /** One hour's height (a zoom level); none: the one fitting `fit`. */
    hourHeight?: number;
    items: ICalendarItem[];
    /**
     * The spans of a day outside working hours, shaded: grey, or red when
     * `offHoursBlocked` (events are refused there).
     */
    offHours?: (day: DateTime) => Array<{ end: DateTime; start: DateTime }>;
    offHoursBlocked?: boolean;
    /** A click on an empty slot: a new event there (half hours). */
    /**
     * Creates an event: over a range selected by dragging (`end`), which
     * may span days, or all-day on the days clicked or dragged over in the
     * all-day row (`end`: the day after the last).
     */
    onCreate?: (start: DateTime, allDay: boolean, end?: DateTime) => void;
    /** A click on a day's header: that day alone. */
    onDay?: (day: DateTime) => void;
    /** The zoom in use, once known (fitted, or `hourHeight`). */
    onHourHeight?: (height: number) => void;
}

/** One line's height in an item, in pixels (`text-xs`, `leading-4`). */
const LINE = 16;

/**
 * An item in the grid: its title, struck when cancelled or done, then as
 * many details as its height holds (a timed one): its start and length,
 * who comes, where, its link. Its actions on a right click or "⋯".
 *
 * @param height - A timed item's height, in pixels; none: one line.
 * @param startLabel - A timed item's start time, as shown.
 */
function ItemButton({
    className,
    dragging,
    edges = { end: true, start: true },
    height,
    innerClassName,
    item,
    onDragStart,
    startLabel,
    style,
}: {
    className?: string;
    /** Being dragged: faded, its new place previewed. */
    dragging?: boolean;
    /** Its edges to drag: top and bottom, else left and right (all-day). */
    edges?: { end: boolean; start: boolean; x?: boolean };
    height?: number;
    innerClassName?: string;
    item: ICalendarItem;
    /** Starts moving it, or its start or end (pressed there). */
    onDragStart?: (
        mode: RescheduleMode,
        e: React.PointerEvent<HTMLElement>,
    ) => void;
    startLabel?: string;
    style?: React.CSSProperties;
}) {
    const details: Array<{
        icon?: React.ReactNode;
        key: string;
        text: string;
    }> = [];
    if (startLabel) {
        const minutes = DateTime.fromISO(item.end)
            .diff(DateTime.fromISO(item.start), 'minutes')
            .as('minutes');
        details.push({
            key: 'when',
            text: `${startLabel} · ${formatLength(minutes)}`,
        });
    }
    if (item.guests && item.guests.yes + item.guests.maybe > 0) {
        details.push({
            icon: <Users />,
            key: 'guests',
            text: item.guests.maybe
                ? `${item.guests.yes} (${item.guests.maybe})`
                : String(item.guests.yes),
        });
    }
    if (item.location && item.location !== item.link) {
        details.push({
            icon: <MapPin />,
            key: 'location',
            text: item.location,
        });
    }
    if (item.link) {
        let host = item.link;
        try {
            host = new URL(item.link).host;
        } catch {
            // Shown whole.
        }
        details.push({ icon: <LinkIcon />, key: 'link', text: host });
    }
    // The title, then the details that fit whole.
    const lines = height ? Math.max(1, Math.floor((height - 4) / LINE)) : 1;
    const shownDetails = details.slice(0, lines - 1);

    const content = (
        <>
            <span
                className={cn(
                    'font-medium',
                    'leading-4',
                    'truncate',
                    (item.status === 'cancelled' || item.done) &&
                        'line-through',
                )}
            >
                {item.title}
            </span>
            {shownDetails.map((d) => (
                <span
                    className={cn(
                        '[&_svg]:shrink-0',
                        '[&_svg]:size-3',
                        'flex',
                        'gap-1',
                        'items-center',
                        'leading-4',
                        'min-w-0',
                        'opacity-80',
                    )}
                    data-slot={`calendar-item-${d.key}`}
                    key={d.key}
                >
                    {d.icon}
                    <span className={cn('truncate')}>{d.text}</span>
                </span>
            ))}
        </>
    );
    const classes = cn(
        'border-l-4',
        'flex',
        'flex-col',
        'h-full',
        'overflow-hidden',
        'px-1.5',
        'py-0.5',
        'rounded-sm',
        'select-none',
        'text-left',
        'text-xs',
        'w-full',

        item.kind === 'busy' && 'border-dashed',
        item.kind === 'busy' && 'text-muted-foreground',
        item.status === 'tentative' && 'border-dashed',
        item.status === 'cancelled' && 'opacity-60',
        item.answer === 'needs_action' && 'italic',
        item.answer === 'declined' && 'line-through',
        item.answer === 'declined' && 'opacity-50',
        item.highlighted && 'animate-pulse',
        item.highlighted && 'ring-2',
        item.highlighted && 'ring-primary',
        innerClassName,
    );
    const inner = item.onOpen ? (
        <button
            className={cn(
                classes,
                'focus-visible:ring-2',
                'hover:brightness-95',
            )}
            data-highlighted={item.highlighted || undefined}
            style={itemStyle(item)}
            title={item.title}
            type="button"
            onClick={(e) => {
                e.stopPropagation();
                item.onOpen?.(e.currentTarget);
            }}
            onPointerDown={(e) => onDragStart?.('move', e)}
        >
            {content}
        </button>
    ) : (
        <div
            className={classes}
            data-highlighted={item.highlighted || undefined}
            style={itemStyle(item)}
            title={item.title}
        >
            {content}
        </div>
    );
    return (
        <CalendarItemMenu actions={item.actions}>
            <div
                className={cn(
                    'group',
                    'relative',

                    item.highlighted && 'z-10',
                    dragging && 'opacity-40',
                    className,
                )}
                data-slot="calendar-item"
                style={style}
            >
                {inner}
                {onDragStart &&
                    (['start', 'end'] as const)
                        .filter((edge) => edges[edge])
                        .map((edge) => (
                            <div
                                aria-hidden
                                className={cn(
                                    'absolute',
                                    'touch-none',
                                    'z-10',

                                    edges.x
                                        ? [
                                              'cursor-ew-resize',
                                              'inset-y-0',
                                              'w-1.5',
                                          ]
                                        : [
                                              'cursor-ns-resize',
                                              'h-1.5',
                                              'inset-x-0',
                                          ],
                                    edge === 'start'
                                        ? edges.x
                                            ? 'left-0'
                                            : 'top-0'
                                        : edges.x
                                          ? 'right-0'
                                          : 'bottom-0',
                                )}
                                data-slot={`calendar-item-resize-${edge}`}
                                key={edge}
                                onPointerDown={(e) => onDragStart(edge, e)}
                            />
                        ))}
                <CalendarItemMore
                    actions={item.actions}
                    className={cn('absolute', 'right-0.5', 'top-0.5')}
                />
            </div>
        </CalendarItemMenu>
    );
}

/**
 * Days side by side with their hours (a week, or one day): all-day items
 * as bars on top, timed ones in place (overlapping ones side by side),
 * the current time marked. Opens scrolled to the morning.
 */
/**
 * Where an item being dragged would go: timed ones by snapped minutes (and
 * whole days when moved), all-day ones by whole days.
 */
function movedTimes(m: {
    allDay: boolean;
    days: number;
    item: ICalendarItem;
    minutes: number;
    mode: RescheduleMode;
}) {
    if (!m.allDay) {
        return rescheduled(
            DateTime.fromISO(m.item.start),
            DateTime.fromISO(m.item.end),
            m.mode,
            m.minutes,
            m.days,
            SNAP,
        );
    }
    // Its days, at midnight UTC, at least one.
    const start = DateTime.fromISO(m.item.start, { zone: 'utc' });
    const end = DateTime.fromISO(m.item.end, { zone: 'utc' });
    return m.mode === 'move'
        ? rescheduled(start, end, 'move', 0, m.days, DAY)
        : rescheduled(start, end, m.mode, m.days * DAY, 0, DAY);
}

export function CalendarWeekView({
    days,
    fit = DEFAULT_FIT,
    hourHeight,
    items,
    offHours,
    offHoursBlocked,
    onCreate,
    onDay,
    onHourHeight,
}: ICalendarWeekViewProps) {
    const { __, locale } = useI18N();
    const lang = locale.luxonCode;
    const scroller = React.useRef<HTMLDivElement>(null);
    const [drag, setDrag] = React.useState<IDrag | null>(null);
    // Days being selected in the all-day row (indexes), released anywhere:
    // one day, or several.
    const [dayDrag, setDayDrag] = React.useState<{
        from: number;
        to: number;
    } | null>(null);
    const dayDragRef = React.useRef(dayDrag);
    dayDragRef.current = dayDrag;
    const creating = React.useRef(onCreate);
    creating.current = onCreate;
    const dragging = dayDrag !== null;
    React.useEffect(() => {
        if (!dragging) return;
        const end = () => {
            const selected = dayDragRef.current;
            setDayDrag(null);
            if (!selected) return;
            const first = Math.min(selected.from, selected.to);
            const last = Math.max(selected.from, selected.to);
            const start = days[first];
            if (!start) return;
            creating.current?.(
                start,
                true,
                first === last ? undefined : days[last]?.plus({ days: 1 }),
            );
        };
        window.addEventListener('pointerup', end, { once: true });
        return () => window.removeEventListener('pointerup', end);
    }, [days, dragging]);
    // Where a click alone was: there, how to create an event, a moment.
    const [hint, setHint] = React.useState<
        (ISelectionPoint & { at: number }) | null
    >(null);
    React.useEffect(() => {
        if (!hint) return;
        const timer = setTimeout(() => setHint(null), HINT_MS);
        return () => clearTimeout(timer);
    }, [hint]);
    // An event being moved, or its start or end: where it was pressed, and
    // how far it went (snapped).
    const [moving, setMoving] = React.useState<{
        /** By whole days, in the all-day row. */
        allDay: boolean;
        days: number;
        from: number;
        item: ICalendarItem;
        minutes: number;
        mode: RescheduleMode;
        moved: boolean;
        x: number;
        y: number;
    } | null>(null);
    const movingRef = React.useRef(moving);
    movingRef.current = moving;
    const grid = React.useRef<HTMLDivElement>(null);
    const columnAt = (x: number) => {
        const columns =
            grid.current?.querySelectorAll<HTMLElement>('[data-day]') ?? [];
        for (let i = 0; i < columns.length; i++) {
            if (x < columns[i]!.getBoundingClientRect().right) return i;
        }
        return Math.max(0, columns.length - 1);
    };
    const startMoving = (
        item: ICalendarItem,
        mode: RescheduleMode,
        e: React.PointerEvent<HTMLElement>,
    ) => {
        if (e.button !== 0 || !item.onReschedule) return;
        // No text selected while dragging (it still closes what is open,
        // a popover: the press goes on).
        e.preventDefault();
        setMoving({
            allDay: item.all_day,
            days: 0,
            from: columnAt(e.clientX),
            item,
            minutes: 0,
            mode,
            moved: false,
            x: e.clientX,
            y: e.clientY,
        });
    };
    const isMoving = moving !== null;
    // Once dragged: its cursor everywhere, and nothing else reacting (no
    // selection, no hover) until released.
    const movingCursor = !moving?.moved
        ? null
        : moving.mode === 'move'
          ? 'grabbing'
          : moving.allDay
            ? 'ew-resize'
            : 'ns-resize';
    React.useEffect(() => {
        if (!movingCursor) return;
        const root = document.documentElement;
        root.dataset.calendarMoving = movingCursor;
        const style = document.createElement('style');
        style.textContent = `html[data-calendar-moving] * { cursor: ${movingCursor} !important; user-select: none !important; } html[data-calendar-moving] body * { pointer-events: none !important; }`;
        document.head.append(style);
        return () => {
            delete root.dataset.calendarMoving;
            style.remove();
        };
    }, [movingCursor]);
    const hourRef = React.useRef(DEFAULT_HOUR);
    React.useEffect(() => {
        if (!isMoving) return;
        const move = (e: PointerEvent) => {
            const current = movingRef.current;
            if (!current) return;
            const minutes = current.allDay
                ? 0
                : Math.round(
                      (((e.clientY - current.y) / hourRef.current) * 60) / SNAP,
                  ) * SNAP;
            const dayShift =
                current.mode === 'move' || current.allDay
                    ? columnAt(e.clientX) - current.from
                    : 0;
            const moved =
                current.moved ||
                Math.abs(e.clientY - current.y) > DRAG_PX ||
                Math.abs(e.clientX - current.x) > DRAG_PX;
            if (
                minutes !== current.minutes ||
                dayShift !== current.days ||
                moved !== current.moved
            ) {
                setMoving({ ...current, days: dayShift, minutes, moved });
            }
        };
        const end = () => {
            const current = movingRef.current;
            setMoving(null);
            if (!current?.moved) return;
            // The click that follows the release isn't one: not opened.
            const swallow = (e: MouseEvent) => {
                e.stopPropagation();
                e.preventDefault();
            };
            window.addEventListener('click', swallow, {
                capture: true,
                once: true,
            });
            setTimeout(
                () =>
                    window.removeEventListener('click', swallow, {
                        capture: true,
                    }),
                0,
            );
            if (current.minutes === 0 && current.days === 0) return;
            const next = movedTimes(current);
            current.item.onReschedule?.(next.start, next.end);
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', end, { once: true });
        return () => {
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', end);
        };
        // The columns are read when needed.
    }, [isMoving]);
    // Where it would go, shown as a selection.
    const movedTo = (() => {
        if (!moving?.moved || moving.allDay || !days.length) return null;
        const next = movedTimes(moving);
        const first = days[0]!.startOf('day');
        const point = (d: DateTime, isEnd: boolean) => {
            const local = d.setZone(first.zone);
            let day = Math.floor(local.startOf('day').diff(first, 'days').days);
            let minute = local.hour * 60 + local.minute;
            // An end at midnight: the day before, at 24:00.
            if (isEnd && minute === 0) {
                day -= 1;
                minute = 24 * 60;
            }
            return { day, minute };
        };
        return { end: point(next.end, true), start: point(next.start, false) };
    })();
    // Where an all-day one would go: the days shown it would cover.
    const movedDays = (() => {
        if (!moving?.moved || !moving.allDay || !days.length) return null;
        const next = movedTimes(moving);
        const dates = days.map((d) => d.toISODate()!);
        const first = next.start.toISODate()!;
        const last = next.end.minus({ days: 1 }).toISODate()!;
        if (last < dates[0]! || first > dates[dates.length - 1]!) return null;
        const from = first < dates[0]! ? 0 : dates.indexOf(first);
        const to =
            last > dates[dates.length - 1]!
                ? dates.length - 1
                : dates.indexOf(last);
        return from < 0 || to < 0 ? null : { from, to };
    })();
    // What is being selected, once dragged: its start and end as shown.
    const selection =
        drag?.moved && days.length
            ? selectionOf(drag.from, drag.to, SNAP, days.length)
            : movedTo;
    const selectionLabel = (() => {
        if (
            !selection ||
            !days[selection.start.day] ||
            !days[selection.end.day]
        ) {
            return '';
        }
        const start = days[selection.start.day]!.plus({
            minutes: selection.start.minute,
        }).setLocale(lang);
        const end = days[selection.end.day]!.plus({
            minutes: selection.end.minute,
        }).setLocale(lang);
        const time = (d: DateTime) => d.toLocaleString(DateTime.TIME_SIMPLE);
        return selection.start.day === selection.end.day
            ? `${time(start)} – ${time(end)}`
            : `${start.toFormat('ccc')} ${time(start)} – ${end.toFormat('ccc')} ${time(end)}`;
    })();
    const [now, setNow] = React.useState(() => DateTime.now());
    React.useEffect(() => {
        const timer = setInterval(() => setNow(DateTime.now()), 60_000);
        return () => clearInterval(timer);
    }, []);
    // The view ends at the window's bottom at most (the page around may
    // grow with its content, the view doesn't): the hours scroll inside.
    const root = React.useRef<HTMLDivElement>(null);
    const [bound, setBound] = React.useState<null | number>(null);
    React.useLayoutEffect(() => {
        const element = root.current;
        if (!element) return;
        const measure = () => {
            const top = element.getBoundingClientRect().top;
            setBound(Math.max(MIN_ROOM, window.innerHeight - top - BOTTOM_GAP));
        };
        measure();
        window.addEventListener('resize', measure);
        return () => window.removeEventListener('resize', measure);
    }, []);
    // The hours' room, as laid out (within that bound, or a smaller box).
    const [room, setRoom] = React.useState<null | number>(null);
    React.useLayoutEffect(() => {
        const element = scroller.current;
        if (!element || bound === null) return;
        const measure = () => {
            if (element.clientHeight) setRoom(element.clientHeight);
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(element);
        return () => observer.disconnect();
    }, [bound]);
    // Fitted: the largest zoom showing the hours to fit whole.
    const fitHours = (fit.end - fit.start) / 60;
    const fitted = room === null ? DEFAULT_HOUR : fitZoom(fitHours, room);
    const hour = hourHeight ?? fitted;
    hourRef.current = hour;
    React.useEffect(() => onHourHeight?.(hour), [hour, onHourHeight]);

    // Opened at the hours to fit; zooming keeps the middle in view.
    const fitStart = fit.start;
    const shownHour = React.useRef<null | number>(null);
    const measured = room !== null;
    const fittingNow = hourHeight === undefined;
    const fitting = React.useRef(fittingNow);
    React.useLayoutEffect(() => {
        const element = scroller.current;
        // Once its room is known, so it opens at the fitted zoom.
        if (!element || !measured) return;
        const before = shownHour.current;
        shownHour.current = hour;
        // Fitting again (no zoom chosen any more): back to the hours.
        const refit = fitting.current !== fittingNow && fittingNow;
        fitting.current = fittingNow;
        if (before === null || refit) {
            element.scrollTop = (fitStart / 60) * hour;
        } else if (before !== hour) {
            const middle = element.scrollTop + element.clientHeight / 2;
            element.scrollTop =
                (middle / before) * hour - element.clientHeight / 2;
        }
    }, [fitStart, fittingNow, hour, measured]);
    // Every so many hours a label, so they never overlap.
    const labelEvery = hour < 24 ? 3 : hour < 32 ? 2 : 1;
    // An item opened from a link: in view.
    const highlighted = items.find((i) => i.highlighted)?.key;
    React.useEffect(() => {
        if (!highlighted) return;
        scroller.current
            ?.querySelector('[data-highlighted]')
            ?.scrollIntoView({ block: 'center' });
    }, [highlighted]);

    const spans = allDaySpans(items, days);
    const rows = spans.reduce((n, s) => Math.max(n, s.row + 1), 0);
    const columns = {
        gridTemplateColumns: `3.5rem repeat(${days.length}, minmax(0, 1fr))`,
    };
    const time = (iso: string) =>
        DateTime.fromISO(iso)
            .setLocale(lang)
            .toLocaleString(DateTime.TIME_SIMPLE);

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
            data-slot="calendar-week-view"
            ref={root}
            style={bound === null ? undefined : { maxHeight: bound }}
        >
            {/* Days, then the all-day row. */}
            <div className={cn('border-b', 'grid')} style={columns}>
                <div />
                {days.map((day) => {
                    const today = day.hasSame(now, 'day');
                    return (
                        <button
                            className={cn(
                                'flex',
                                'flex-col',
                                'items-center',
                                'py-1.5',
                                'text-xs',

                                onDay ? 'hover:bg-accent' : 'cursor-default',
                            )}
                            disabled={!onDay}
                            key={day.toISODate()}
                            type="button"
                            onClick={() => onDay?.(day)}
                        >
                            <span
                                className={cn(
                                    'text-muted-foreground',
                                    'uppercase',
                                )}
                            >
                                {day.setLocale(lang).toFormat('ccc')}
                            </span>
                            <span
                                className={cn(
                                    'flex',
                                    'font-semibold',
                                    'items-center',
                                    'justify-center',
                                    'rounded-full',
                                    'size-7',
                                    'text-base',

                                    today && 'bg-primary',
                                    today && 'text-primary-foreground',
                                )}
                            >
                                {day.day}
                            </span>
                        </button>
                    );
                })}
            </div>
            <div className={cn('border-b', 'grid', 'min-h-8')} style={columns}>
                <div
                    className={cn(
                        'pr-1',
                        'pt-1',
                        'text-[10px]',
                        'text-muted-foreground',
                        'text-right',
                    )}
                >
                    {__('All day')}
                </div>
                <div
                    className={cn('gap-0.5', 'grid', 'py-0.5')}
                    data-slot="calendar-week-all-day"
                    style={{
                        gridColumn: `2 / span ${days.length}`,
                        gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))`,
                        // A row more when events can be added: for its label.
                        gridTemplateRows: `repeat(${Math.max(rows + (onCreate ? 1 : 0), 1)}, 1.375rem)`,
                    }}
                    onPointerMove={(e) => {
                        // Dragged over: the days under the pointer.
                        if (!dayDrag) return;
                        const box = e.currentTarget.getBoundingClientRect();
                        const to = Math.max(
                            0,
                            Math.min(
                                days.length - 1,
                                Math.floor(
                                    ((e.clientX - box.left) / box.width) *
                                        days.length,
                                ),
                            ),
                        );
                        if (to !== dayDrag.to) setDayDrag({ ...dayDrag, to });
                    }}
                >
                    {/* Behind the events: each day, to add one on it. */}
                    {onCreate &&
                        days.map((day, index) => (
                            <button
                                aria-label={__(
                                    'Add an all-day event on %s',
                                    day
                                        .setLocale(lang)
                                        .toLocaleString(DateTime.DATE_MED),
                                )}
                                className={cn(
                                    'cursor-pointer',
                                    'data-selected:bg-primary/20',
                                    'flex',
                                    'group/add',
                                    'hover:bg-accent/60',
                                    'items-end',
                                    'px-1.5',
                                    'rounded-sm',
                                    'text-left',
                                )}
                                data-selected={
                                    (dayDrag &&
                                        index >=
                                            Math.min(
                                                dayDrag.from,
                                                dayDrag.to,
                                            ) &&
                                        index <=
                                            Math.max(
                                                dayDrag.from,
                                                dayDrag.to,
                                            )) ||
                                    undefined
                                }
                                data-slot="calendar-week-add-all-day"
                                key={day.toISODate()}
                                style={{
                                    gridColumn: index + 1,
                                    gridRow: '1 / -1',
                                }}
                                title={__('Add an all-day event')}
                                type="button"
                                onClick={(e) => {
                                    // The keyboard: that day (the pointer
                                    // drags).
                                    if (e.detail === 0) onCreate(day, true);
                                }}
                                onPointerDown={(e) => {
                                    if (e.button !== 0) return;
                                    e.preventDefault();
                                    setDayDrag({ from: index, to: index });
                                }}
                            >
                                <span
                                    className={cn(
                                        'group-hover/add:opacity-100',
                                        'leading-5.5',
                                        'opacity-0',
                                        'text-muted-foreground',
                                        'text-xs',
                                        'truncate',
                                    )}
                                >
                                    {__('+ All-day event')}
                                </span>
                            </button>
                        ))}
                    {movedDays && (
                        <div
                            aria-hidden
                            className={cn(
                                'bg-primary/10',
                                'border',
                                'border-dashed',
                                'border-primary',
                                'pointer-events-none',
                                'rounded-sm',
                            )}
                            data-slot="calendar-week-moved-all-day"
                            style={{
                                gridColumn: `${movedDays.from + 1} / ${movedDays.to + 2}`,
                                gridRow: '1 / -1',
                            }}
                        />
                    )}
                    {spans.map((s) => (
                        <ItemButton
                            className={cn('mx-0.5')}
                            dragging={
                                moving?.moved && moving.item.key === s.item.key
                            }
                            edges={{
                                // Its first or last day, when shown.
                                end: !s.continues.after,
                                start: !s.continues.before,
                                x: true,
                            }}
                            innerClassName={cn(
                                s.continues.before && 'rounded-l-none',
                                s.continues.after && 'rounded-r-none',
                            )}
                            item={s.item as ICalendarItem}
                            key={s.item.key}
                            style={{
                                gridColumn: `${s.start + 1} / span ${s.span}`,
                                gridRow: s.row + 1,
                            }}
                            onDragStart={
                                (s.item as ICalendarItem).onReschedule
                                    ? (mode, e) =>
                                          startMoving(
                                              s.item as ICalendarItem,
                                              mode,
                                              e,
                                          )
                                    : undefined
                            }
                        />
                    ))}
                </div>
            </div>
            {/* The hours. */}
            <div
                className={cn('flex-1', 'min-h-0', 'overflow-y-auto')}
                ref={scroller}
            >
                <div
                    className={cn('grid', 'relative')}
                    ref={grid}
                    style={{ ...columns, height: hour * 24 }}
                >
                    <div className={cn('relative')}>
                        {Array.from({ length: 23 }, (_, i) => i + 1)
                            .filter((h) => h % labelEvery === 0)
                            .map((h) => (
                                <span
                                    className={cn(
                                        '-translate-y-1/2',
                                        'absolute',
                                        'pr-1',
                                        'right-0',
                                        'text-[10px]',
                                        'text-muted-foreground',
                                    )}
                                    key={h}
                                    style={{ top: h * hour }}
                                >
                                    {days[0]
                                        .set({ hour: h, minute: 0 })
                                        .setLocale(lang)
                                        .toLocaleString(DateTime.TIME_SIMPLE)}
                                </span>
                            ))}
                    </div>
                    {days.map((day, dayIndex) => (
                        <div
                            className={cn(
                                'border-l',
                                'relative',
                                'select-none',
                                'touch-pan-y',

                                onCreate && 'cursor-pointer',
                            )}
                            data-day={day.toISODate()}
                            key={day.toISODate()}
                            style={{
                                backgroundImage: `repeating-linear-gradient(to bottom, transparent 0 ${hour - 1}px, oklch(var(--border)) ${hour - 1}px ${hour}px)`,
                            }}
                            onPointerCancel={() => setDrag(null)}
                            onPointerDown={(e) => {
                                // On the grid itself, not on an event.
                                if (
                                    !onCreate ||
                                    e.button !== 0 ||
                                    e.target !== e.currentTarget
                                ) {
                                    return;
                                }
                                try {
                                    e.currentTarget.setPointerCapture(
                                        e.pointerId,
                                    );
                                } catch {
                                    // Followed without capture.
                                }
                                const at = {
                                    day: dayIndex,
                                    minute: minuteAt(e, hour),
                                };
                                setDrag({
                                    from: at,
                                    moved: false,
                                    to: at,
                                    x: e.clientX,
                                    y: e.clientY,
                                });
                            }}
                            // Any column follows and ends the selection: the
                            // pointer may not stay captured by the first.
                            onPointerMove={(e) => {
                                if (!drag) return;
                                const to = {
                                    day: dayAt(e, days.length),
                                    minute: minuteAt(e, hour),
                                };
                                const moved =
                                    drag.moved ||
                                    Math.abs(e.clientY - drag.y) > DRAG_PX ||
                                    Math.abs(e.clientX - drag.x) > DRAG_PX;
                                if (
                                    to.day !== drag.to.day ||
                                    to.minute !== drag.to.minute ||
                                    moved !== drag.moved
                                ) {
                                    setDrag({ ...drag, moved, to });
                                }
                            }}
                            onPointerUp={() => {
                                if (!drag) return;
                                setDrag(null);
                                if (!onCreate) return;
                                // A click alone creates nothing (it closes
                                // what's open): it says how to.
                                if (!drag.moved) {
                                    setHint({ ...drag.from, at: Date.now() });
                                    return;
                                }
                                const range = selectionOf(
                                    drag.from,
                                    drag.to,
                                    SNAP,
                                    days.length,
                                );
                                onCreate(
                                    days[range.start.day]!.plus({
                                        minutes: range.start.minute,
                                    }),
                                    false,
                                    days[range.end.day]!.plus({
                                        minutes: range.end.minute,
                                    }),
                                );
                            }}
                        >
                            {offHours?.(day).map((span) => {
                                const from = span.start.diff(
                                    day,
                                    'minutes',
                                ).minutes;
                                const to = span.end.diff(
                                    day,
                                    'minutes',
                                ).minutes;
                                return (
                                    <div
                                        aria-hidden
                                        className={cn(
                                            'absolute',
                                            'inset-x-0',
                                            'pointer-events-none',

                                            offHoursBlocked
                                                ? 'bg-destructive/10'
                                                : 'bg-muted/70',
                                        )}
                                        data-blocked={
                                            offHoursBlocked || undefined
                                        }
                                        data-slot="calendar-week-off-hours"
                                        key={from}
                                        style={{
                                            height: ((to - from) / 60) * hour,
                                            top: (from / 60) * hour,
                                        }}
                                    />
                                );
                            })}
                            {hint?.day === dayIndex && (
                                <div
                                    className={cn(
                                        '-translate-x-1/2',
                                        '-translate-y-full',
                                        'absolute',
                                        'bg-popover',
                                        'border',
                                        'left-1/2',
                                        'max-w-48',
                                        'pointer-events-none',
                                        'px-2',
                                        'py-1',
                                        'rounded-md',
                                        'shadow-md',
                                        'text-center',
                                        'text-popover-foreground',
                                        'text-xs',
                                        'w-max',
                                        'z-30',
                                    )}
                                    data-slot="calendar-week-hint"
                                    key={hint.at}
                                    role="status"
                                    style={{
                                        top: (hint.minute / 60) * hour - 4,
                                    }}
                                >
                                    {__(
                                        'Drag over a time range to create an event.',
                                    )}
                                </div>
                            )}
                            {selection &&
                                (() => {
                                    const part = selectionOnDay(
                                        selection,
                                        dayIndex,
                                    );
                                    if (!part) return null;
                                    const first =
                                        dayIndex === selection.start.day;
                                    return (
                                        <div
                                            aria-hidden
                                            className={cn(
                                                'absolute',
                                                'bg-primary/20',
                                                'border',
                                                'border-dashed',
                                                'border-primary',
                                                'left-0.5',
                                                'pointer-events-none',
                                                'px-1.5',
                                                'right-0.5',
                                                'rounded-sm',
                                                'text-xs',
                                                'z-20',
                                            )}
                                            data-slot="calendar-week-selection"
                                            style={{
                                                height:
                                                    ((part.end - part.start) /
                                                        60) *
                                                    hour,
                                                top: (part.start / 60) * hour,
                                            }}
                                        >
                                            {first && selectionLabel}
                                        </div>
                                    );
                                })()}
                            {layoutDay(items, day).map((b) => (
                                <ItemButton
                                    className={cn('absolute')}
                                    dragging={
                                        moving?.moved &&
                                        moving.item.key === b.item.key
                                    }
                                    height={Math.max(
                                        ((b.endMinute - b.startMinute) / 60) *
                                            hour -
                                            2,
                                        14,
                                    )}
                                    item={b.item as ICalendarItem}
                                    key={b.item.key}
                                    startLabel={time(
                                        (b.item as ICalendarItem).start,
                                    )}
                                    style={{
                                        height: Math.max(
                                            ((b.endMinute - b.startMinute) /
                                                60) *
                                                hour -
                                                2,
                                            14,
                                        ),
                                        left: `calc(${(b.column / b.columns) * 100}% + 2px)`,
                                        top: (b.startMinute / 60) * hour + 1,
                                        width: `calc(${100 / b.columns}% - 4px)`,
                                    }}
                                    onDragStart={
                                        (b.item as ICalendarItem).onReschedule
                                            ? (mode, e) =>
                                                  startMoving(
                                                      b.item as ICalendarItem,
                                                      mode,
                                                      e,
                                                  )
                                            : undefined
                                    }
                                />
                            ))}
                            {day.hasSame(now, 'day') && (
                                <div
                                    aria-hidden
                                    className={cn(
                                        'absolute',
                                        'bg-destructive',
                                        'h-0.5',
                                        'left-0',
                                        'pointer-events-none',
                                        'right-0',
                                    )}
                                    style={{
                                        top:
                                            ((now.hour * 60 + now.minute) /
                                                60) *
                                            hour,
                                    }}
                                />
                            )}
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
