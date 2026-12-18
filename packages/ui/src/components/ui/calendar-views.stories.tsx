import { viewRange } from '@busypeople/lib/calendars/range';
import { CalendarMiniMonth } from '@busypeople/ui/components/calendar-mini-month';
import { CalendarMonthView } from '@busypeople/ui/components/calendar-month-view';
import { CalendarWeekView } from '@busypeople/ui/components/calendar-week-view';
import type { ICalendarItem } from '@busypeople/ui/lib/calendar-items';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { DateTime } from 'luxon';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

const anchor = DateTime.fromISO('2026-11-25T10:00');
const at = (day: number, hour: number, minute = 0) =>
    anchor.set({ day, hour, minute }).toISO()!;
const open = fn();

const items: ICalendarItem[] = [
    {
        all_day: false,
        color: '#2563eb',
        end: at(25, 10),
        key: 'standup',
        kind: 'event',
        onOpen: open,
        start: at(25, 9),
        title: 'Stand-up',
    },
    {
        all_day: false,
        color: '#16a34a',
        end: at(25, 11),
        key: 'review',
        kind: 'event',
        onOpen: open,
        start: at(25, 9, 30),
        status: 'tentative',
        title: 'Design review',
    },
    {
        all_day: false,
        end: at(26, 15),
        key: 'busy',
        kind: 'busy',
        start: at(26, 14),
        title: 'Busy',
    },
    {
        all_day: true,
        color: '#f59e0b',
        end: '2026-11-27T00:00:00Z',
        key: 'offsite',
        kind: 'event',
        onOpen: open,
        start: '2026-11-24T00:00:00Z',
        title: 'Offsite',
    },
    {
        all_day: true,
        done: true,
        end: '2026-11-28T00:00:00Z',
        key: 'milestone',
        kind: 'project',
        onOpen: open,
        start: '2026-11-27T00:00:00Z',
        title: 'Beta',
    },
];

const meta: Meta<{
    onCreate?: unknown;
    onHourHeight?: unknown;
    onSelect?: unknown;
}> = {
    title: 'UI/CalendarViews',
};
export default meta;
type Story = StoryObj<{
    onCreate?: unknown;
    onHourHeight?: unknown;
    onSelect?: unknown;
}>;

/** A week: overlapping events side by side, an all-day bar, a busy slot. */
export const Week: Story = {
    play: async ({ canvas }) => {
        open.mockClear();
        await expect(canvas.getByText('Offsite')).toBeInTheDocument();
        // A busy slot is not a button.
        await expect(canvas.getByTitle('Busy').tagName).toBe('DIV');
        await userEvent.click(canvas.getByRole('button', { name: /Stand-up/ }));
        await expect(open).toHaveBeenCalled();
    },
    render: () => {
        const { days } = viewRange('week', anchor, 1);
        return (
            <div style={{ display: 'flex', height: 600 }}>
                <CalendarWeekView
                    days={days}
                    hourHeight={48}
                    items={items}
                    onCreate={fn()}
                />
            </div>
        );
    },
};

/** Monday to Friday, 08:00–12:00 and 14:00–18:00, in the viewer's zone. */
const offHours = (day: DateTime) => {
    if (day.weekday > 5) return [{ end: day.plus({ days: 1 }), start: day }];
    return [
        { end: day.set({ hour: 8 }), start: day },
        { end: day.set({ hour: 14 }), start: day.set({ hour: 12 }) },
        { end: day.plus({ days: 1 }), start: day.set({ hour: 18 }) },
    ];
};

/** Hours outside working hours: shaded grey, events still allowed. */
export const OffHours: Story = {
    play: async ({ canvasElement }) => {
        const shades = canvasElement.querySelectorAll<HTMLElement>(
            '[data-slot="calendar-week-off-hours"]',
        );
        // Five weekdays of three spans, and a whole weekend day twice.
        await expect(shades).toHaveLength(17);
        await expect(shades[0]?.dataset.blocked).toBeUndefined();
        // 12:00 to 14:00: two hours of 48 pixels, from 12 × 48.
        await expect(shades[1]?.style.top).toBe(`${12 * 48}px`);
        await expect(shades[1]?.style.height).toBe(`${2 * 48}px`);
        await expect(getComputedStyle(shades[1]!).pointerEvents).toBe('none');
    },
    render: () => {
        const { days } = viewRange('week', anchor, 1);
        return (
            <div style={{ display: 'flex', height: 600 }}>
                <CalendarWeekView
                    days={days}
                    hourHeight={48}
                    items={items}
                    offHours={offHours}
                    onCreate={fn()}
                />
            </div>
        );
    },
};

/** Events refused outside working hours: those hours shaded red. */
export const OffHoursBlocked: Story = {
    play: async ({ canvasElement }) => {
        const shade = canvasElement.querySelector<HTMLElement>(
            '[data-slot="calendar-week-off-hours"]',
        )!;
        await expect(shade.dataset.blocked).toBe('true');
        await expect(shade.className).toContain('bg-destructive/10');
    },
    render: () => {
        const { days } = viewRange('week', anchor, 1);
        return (
            <div style={{ display: 'flex', height: 600 }}>
                <CalendarWeekView
                    days={days}
                    hourHeight={48}
                    items={items}
                    offHours={offHours}
                    offHoursBlocked
                    onCreate={fn()}
                />
            </div>
        );
    },
};

/** The hours' grid of a week view, and its height for one hour. */
const hoursGrid = (root: HTMLElement) => {
    const grid = root.querySelector<HTMLElement>(
        '[data-slot="calendar-week-view"] .overflow-y-auto',
    )!;
    const height = parseInt(
        (grid.firstElementChild as HTMLElement).style.height,
        10,
    );
    return { grid, hour: height / 24 };
};

/** A zoom chosen: that hour height, whatever the room. */
export const Zoomed: Story = {
    args: { onHourHeight: fn() },
    play: async ({ args, canvasElement }) => {
        await waitFor(() => expect(hoursGrid(canvasElement).hour).toBe(96));
        await expect(args.onHourHeight).toHaveBeenCalledWith(96);
    },
    render: (args) => {
        const { days } = viewRange('week', anchor, 1);
        return (
            <div style={{ display: 'flex', height: 600 }}>
                <CalendarWeekView
                    days={days}
                    hourHeight={96}
                    items={items}
                    onHourHeight={args.onHourHeight as (h: number) => void}
                />
            </div>
        );
    },
};

/**
 * No zoom chosen: the largest showing the hours to fit (9:00 to 18:00)
 * whole, opened at their start.
 */
export const FitsWorkingHours: Story = {
    play: async ({ canvasElement }) => {
        await waitFor(() => {
            const { grid, hour } = hoursGrid(canvasElement);
            // Nine hours fit, the next level up would not.
            expect(hour * 9).toBeLessThanOrEqual(grid.clientHeight);
            expect(Math.round(grid.scrollTop / hour)).toBe(9);
        });
    },
    render: () => {
        const { days } = viewRange('week', anchor, 1);
        return (
            <div style={{ display: 'flex', height: 600 }}>
                <CalendarWeekView
                    days={days}
                    fit={{ end: 18 * 60, start: 9 * 60 }}
                    items={items}
                />
            </div>
        );
    },
};

const see = fn();
const remove = fn();

/** A meeting with guests, a room and a video call link. */
const meeting: ICalendarItem = {
    actions: [
        { label: 'See', onSelect: see },
        { destructive: true, label: 'Delete', onSelect: remove },
    ],
    all_day: false,
    color: '#2563eb',
    end: at(24, 15, 30),
    guests: { maybe: 1, yes: 3 },
    key: 'meeting',
    kind: 'event',
    link: 'https://meet.example.com/abc-defg',
    location: 'Room A',
    onOpen: open,
    start: at(24, 14),
    title: 'Planning',
};

const weekOf = (item: ICalendarItem, hourHeight: number) => {
    const { days } = viewRange('week', anchor, 1);
    return (
        <div style={{ display: 'flex', height: 600 }}>
            <CalendarWeekView
                days={days}
                hourHeight={hourHeight}
                items={[item]}
            />
        </div>
    );
};

/** Room enough: its start and length, who comes, where, its link. */
export const Details: Story = {
    play: async ({ canvas, canvasElement }) => {
        const slot = (name: string) =>
            canvasElement.querySelector(`[data-slot="calendar-item-${name}"]`);
        await expect(slot('when')).toHaveTextContent('1 h 30');
        // Three accepted, one maybe.
        await expect(slot('guests')).toHaveTextContent('3 (1)');
        await expect(slot('location')).toHaveTextContent('Room A');
        await expect(slot('link')).toHaveTextContent('meet.example.com');
        await userEvent.click(canvas.getByRole('button', { name: /Planning/ }));
        await expect(open).toHaveBeenCalledWith(expect.any(HTMLElement));
    },
    render: () => weekOf(meeting, 96),
};

/** The details that fit whole: none at 24 px an hour, three at 48. */
export const DetailsByZoom: Story = {
    play: async ({ canvasElement }) => {
        const details = () =>
            [
                ...canvasElement.querySelectorAll<HTMLElement>(
                    '[data-slot^="calendar-item-"]',
                ),
            ]
                .map((e) => e.dataset.slot)
                .filter((slot) => slot !== 'calendar-item-more');
        // 1 h 30 at 24 px: 34 px, the title alone.
        await expect(details()).toEqual([]);
    },
    render: () => weekOf(meeting, 24),
};

/** At 48 px an hour (70 px): the title and three lines. */
export const DetailsByZoomLarger: Story = {
    play: async ({ canvasElement }) => {
        const details = [
            ...canvasElement.querySelectorAll<HTMLElement>(
                '[data-slot^="calendar-item-"]',
            ),
        ]
            .map((e) => e.dataset.slot)
            .filter((slot) => slot !== 'calendar-item-more');
        await expect(details).toEqual([
            'calendar-item-when',
            'calendar-item-guests',
            'calendar-item-location',
        ]);
    },
    render: () => weekOf(meeting, 48),
};

/** Its actions: on a right click, and behind "⋯". */
export const ItemMenu: Story = {
    play: async ({ canvas, canvasElement }) => {
        see.mockClear();
        remove.mockClear();
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.pointer({
            keys: '[MouseRight]',
            target: canvas.getByRole('button', { name: /Planning/ }),
        });
        await userEvent.click(
            await body.findByRole('menuitem', { name: 'See' }),
        );
        // Once the menu is closed.
        await waitFor(() => expect(see).toHaveBeenCalled());

        await userEvent.click(canvas.getByRole('button', { name: 'Actions' }));
        await userEvent.click(
            await body.findByRole('menuitem', { name: 'Delete' }),
        );
        await waitFor(() => expect(remove).toHaveBeenCalled());
    },
    render: () => weekOf(meeting, 96),
};

/** An event opened from a link: it pulses, and is scrolled to. */
export const Highlighted: Story = {
    play: async ({ canvas }) => {
        const review = canvas.getByRole('button', { name: /Stand-up/ });
        await expect(review).toHaveAttribute('data-highlighted', 'true');
        await expect(review).toHaveClass('animate-pulse');
        await expect(
            canvas.getByRole('button', { name: /Offsite/ }),
        ).not.toHaveAttribute('data-highlighted');
    },
    render: () => {
        const { days } = viewRange('week', anchor, 1);
        return (
            <div style={{ display: 'flex', height: 600 }}>
                <CalendarWeekView
                    days={days}
                    hourHeight={48}
                    items={items.map((i) =>
                        i.key === 'standup' ? { ...i, highlighted: true } : i,
                    )}
                />
            </div>
        );
    },
};

/** Invitations, by the user's answer: waiting, maybe, declined. */
export const Invitations: Story = {
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('button', { name: /Stand-up/ }),
        ).toHaveClass('italic');
        await expect(
            canvas.getByRole('button', { name: /Design review/ }),
        ).toHaveClass('line-through');
    },
    render: () => {
        const { days } = viewRange('week', anchor, 1);
        const answers: Record<string, ICalendarItem['answer']> = {
            review: 'declined',
            standup: 'needs_action',
        };
        return (
            <div style={{ display: 'flex', height: 600 }}>
                <CalendarWeekView
                    days={days}
                    hourHeight={48}
                    items={items.map((i) =>
                        answers[i.key] ? { ...i, answer: answers[i.key] } : i,
                    )}
                />
            </div>
        );
    },
};

/** A click on an empty half hour: a new event there. */
/** Dragging over hours selects them: a new event over that range. */
export const CreatesByDragging: Story = {
    args: { onCreate: fn() },
    play: async ({ args, canvasElement }) => {
        const column = canvasElement.querySelector<HTMLElement>(
            '[data-day="2026-11-24"]',
        )!;
        const box = column.getBoundingClientRect();
        const y = (hour: number) => box.top + hour * 48;
        // From 10:05 down to 11:40: 10:00 to 11:45.
        await userEvent.pointer([
            {
                coords: { clientX: box.left + 10, clientY: y(10.1) },
                keys: '[MouseLeft>]',
                target: column,
            },
            {
                coords: { clientX: box.left + 10, clientY: y(11.66) },
                target: column,
            },
            { keys: '[/MouseLeft]', target: column },
        ]);
        const [start, allDay, end] = (args.onCreate as ReturnType<typeof fn>)
            .mock.calls[0];
        await expect((start as DateTime).toFormat('yyyy-MM-dd HH:mm')).toBe(
            '2026-11-24 10:00',
        );
        await expect((end as DateTime).toFormat('HH:mm')).toBe('11:45');
        await expect(allDay).toBe(false);
    },
    render: (args) => {
        const { days } = viewRange('week', anchor, 1);
        return (
            <div style={{ display: 'flex', height: 600 }}>
                <CalendarWeekView
                    days={days}
                    hourHeight={48}
                    items={[]}
                    onCreate={args.onCreate as never}
                />
            </div>
        );
    },
};

/** Monday's and Tuesday's columns, and where a time is on them. */
const overDays = (root: HTMLElement) => {
    const monday = root.querySelector<HTMLElement>('[data-day="2026-11-23"]')!;
    const tuesday = root.querySelector<HTMLElement>('[data-day="2026-11-24"]')!;
    const box = monday.getBoundingClientRect();
    return {
        from: { clientX: box.left + 10, clientY: box.top + 22.1 * 48 },
        monday,
        to: {
            clientX: tuesday.getBoundingClientRect().left + 10,
            clientY: box.top + 8.8 * 48,
        },
    };
};

/** Dragging over days: the selection shows on each, its label on the first. */
export const SelectsOverDays: Story = {
    args: { onCreate: fn() },
    play: async ({ canvasElement }) => {
        const { from, monday, to } = overDays(canvasElement);
        await userEvent.pointer([
            { coords: from, keys: '[MouseLeft>]', target: monday },
            { coords: to, target: monday },
        ]);
        const parts = canvasElement.querySelectorAll(
            '[data-slot="calendar-week-selection"]',
        );
        await expect(parts).toHaveLength(2);
        await expect(parts[0]).toHaveTextContent(/Mon .* – Tue /);
    },
    render: (args) => {
        const { days } = viewRange('week', anchor, 1);
        return (
            <div style={{ display: 'flex', height: 600 }}>
                <CalendarWeekView
                    days={days}
                    hourHeight={48}
                    items={[]}
                    onCreate={args.onCreate as never}
                />
            </div>
        );
    },
};

/** Dragged from Monday 22:00 to Tuesday 08:50: Monday 22:00 to 09:00. */
export const CreatesOverDays: Story = {
    args: { onCreate: fn() },
    play: async ({ args, canvasElement }) => {
        const { from, monday, to } = overDays(canvasElement);
        await userEvent.pointer([
            { coords: from, keys: '[MouseLeft>]', target: monday },
            { coords: to, target: monday },
            { keys: '[/MouseLeft]', target: monday },
        ]);
        const [start, allDay, end] = (args.onCreate as ReturnType<typeof fn>)
            .mock.calls[0];
        await expect((start as DateTime).toFormat('yyyy-MM-dd HH:mm')).toBe(
            '2026-11-23 22:00',
        );
        await expect((end as DateTime).toFormat('yyyy-MM-dd HH:mm')).toBe(
            '2026-11-24 09:00',
        );
        await expect(allDay).toBe(false);
    },
    render: (args) => {
        const { days } = viewRange('week', anchor, 1);
        return (
            <div style={{ display: 'flex', height: 600 }}>
                <CalendarWeekView
                    days={days}
                    hourHeight={48}
                    items={[]}
                    onCreate={args.onCreate as never}
                />
            </div>
        );
    },
};

/** Dragged over Tuesday to Thursday in the all-day row: those days. */
export const CreatesAllDayOverDays: Story = {
    args: { onCreate: fn() },
    play: async ({ args, canvas }) => {
        const add = canvas.getAllByRole('button', {
            name: /Add an all-day event on/,
        });
        const at = (index: number) => {
            const box = add[index]!.getBoundingClientRect();
            return { clientX: box.left + 10, clientY: box.top + 5 };
        };
        await userEvent.pointer([
            { coords: at(1), keys: '[MouseLeft>]', target: add[1]! },
            { coords: at(3), target: add[3]! },
        ]);
        // Tuesday to Thursday, shown selected.
        await expect(add.map((b) => b.hasAttribute('data-selected'))).toEqual([
            false,
            true,
            true,
            true,
            false,
            false,
            false,
        ]);
        // Released (user-event drops a release in a call of its own).
        add[3]!.dispatchEvent(
            new PointerEvent('pointerup', { bubbles: true, ...at(3) }),
        );
        await waitFor(() => expect(args.onCreate).toHaveBeenCalled());
        const [start, allDay, end] = (args.onCreate as ReturnType<typeof fn>)
            .mock.calls[0];
        await expect((start as DateTime).toISODate()).toBe('2026-11-24');
        await expect(allDay).toBe(true);
        // The day after the last.
        await expect((end as DateTime).toISODate()).toBe('2026-11-27');
    },
    render: (args) => {
        const { days } = viewRange('week', anchor, 1);
        return (
            <div style={{ display: 'flex', height: 600 }}>
                <CalendarWeekView
                    days={days}
                    hourHeight={48}
                    items={[]}
                    onCreate={args.onCreate as never}
                />
            </div>
        );
    },
};

/**
 * A click alone in the hours creates nothing (it closes what's open); in
 * the all-day row, an all-day event on that day.
 */
export const ClickCreatesNothing: Story = {
    args: { onCreate: fn() },
    play: async ({ args, canvas, canvasElement }) => {
        const column = canvasElement.querySelector<HTMLElement>(
            '[data-day="2026-11-23"]',
        )!;
        const box = column.getBoundingClientRect();
        await userEvent.pointer({
            coords: { clientX: box.left + 10, clientY: box.top + 14.25 * 48 },
            keys: '[MouseLeft]',
            target: column,
        });
        await expect(args.onCreate).not.toHaveBeenCalled();
        // It says how, there.
        await expect(await canvas.findByRole('status')).toHaveTextContent(
            'Drag over a time range to create an event.',
        );

        // Each day of the all-day row: an all-day event on it.
        const add = canvas.getAllByRole('button', {
            name: /Add an all-day event on/,
        });
        await expect(add).toHaveLength(7);
        await expect(add[0]).toHaveTextContent('+ All-day event');
        await userEvent.click(add[0]!);
        const [start, allDay] = (args.onCreate as ReturnType<typeof fn>).mock
            .calls[0];
        await expect((start as DateTime).toISODate()).toBe('2026-11-23');
        await expect(allDay).toBe(true);
    },
    render: (args) => {
        const { days } = viewRange('week', anchor, 1);
        return (
            <div style={{ display: 'flex', height: 600 }}>
                <CalendarWeekView
                    days={days}
                    hourHeight={48}
                    items={[]}
                    onCreate={args.onCreate as never}
                />
            </div>
        );
    },
};

/** A month: bars across days, timed lines, done project items struck. */
export const Month: Story = {
    play: async ({ canvas }) => {
        await expect(canvas.getByText('Offsite')).toBeInTheDocument();
        await expect(canvas.getByText('Beta')).toHaveClass('line-through');
        await expect(canvas.getByText('Stand-up')).toBeInTheDocument();
    },
    render: () => {
        const { days } = viewRange('month', anchor, 1);
        return (
            <div style={{ display: 'flex', height: 700 }}>
                <CalendarMonthView
                    days={days}
                    items={items}
                    month={anchor}
                    onDay={fn()}
                />
            </div>
        );
    },
};

const monthCreate = fn();

/** A day's events by time, though given in different time zones. */
export const MonthSortsAcrossTimeZones: Story = {
    play: async ({ canvas }) => {
        const first = canvas.getByText(/Recurring, 11:30 UTC/);
        const second = canvas.getByText(/Single, 11:45 UTC/);
        await expect(
            first.compareDocumentPosition(second) &
                Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy();
    },
    render: () => {
        const { days } = viewRange('month', anchor, 1);
        const event = (title: string, start: string): ICalendarItem => ({
            all_day: false,
            end: DateTime.fromISO(start).plus({ minutes: 15 }).toISO()!,
            key: title,
            kind: 'event',
            start,
            title,
        });
        return (
            <div style={{ display: 'flex', height: 600 }}>
                <CalendarMonthView
                    days={days}
                    items={[
                        event('Single, 11:45 UTC', '2026-11-18T11:45:00Z'),
                        event(
                            'Recurring, 11:30 UTC',
                            '2026-11-18T12:30:00+01:00',
                        ),
                    ]}
                    month={anchor}
                />
            </div>
        );
    },
};

/**
 * An all-day item clicked in a month opens it: not a new event on its
 * day as well (that would close what it opens).
 */
export const MonthAllDayOpens: Story = {
    play: async ({ canvas }) => {
        open.mockClear();
        await userEvent.click(canvas.getByRole('button', { name: 'Beta' }));
        await expect(open).toHaveBeenCalledOnce();
        await expect(monthCreate).not.toHaveBeenCalled();
    },
    render: () => {
        const { days } = viewRange('month', anchor, 1);
        return (
            <div style={{ display: 'flex', height: 700 }}>
                <CalendarMonthView
                    days={days}
                    items={items}
                    month={anchor}
                    onCreate={monthCreate}
                    onDay={fn()}
                />
            </div>
        );
    },
};

/** The small month: the selected day, and moving to the next month. */
export const MiniMonth: Story = {
    args: { onSelect: fn() },
    play: async ({ args, canvas }) => {
        await expect(canvas.getByText(/November 2026/)).toBeInTheDocument();
        await userEvent.click(
            canvas.getByRole('button', { name: 'Next month' }),
        );
        await expect(canvas.getByText(/December 2026/)).toBeInTheDocument();
        await userEvent.click(
            canvas.getByRole('button', { name: /December 3, 2026/ }),
        );
        await expect(args.onSelect).toHaveBeenCalled();
    },
    render: (args) => (
        <div style={{ width: 260 }}>
            <CalendarMiniMonth
                first={1}
                selected={anchor}
                onSelect={args.onSelect as never}
            />
        </div>
    ),
};

const reschedule = fn();

/** Tuesday's 14:00 to 15:00 meeting, which can be moved. */
const movable: ICalendarItem = {
    all_day: false,
    color: '#2563eb',
    end: at(24, 15),
    key: 'movable',
    kind: 'event',
    onOpen: open,
    onReschedule: reschedule,
    start: at(24, 14),
    title: 'Movable',
};

const movableWeek = () => {
    const { days } = viewRange('week', anchor, 1);
    return (
        <div style={{ display: 'flex', height: 600 }}>
            <CalendarWeekView days={days} hourHeight={48} items={[movable]} />
        </div>
    );
};

/** The time `reschedule` was last called with. */
const rescheduledTo = () => {
    const [start, end] = reschedule.mock.lastCall as [DateTime, DateTime];
    return `${start.toFormat('ccc HH:mm')} - ${end.toFormat('ccc HH:mm')}`;
};

/** Dragged an hour and a half down and a day on: moved there, whole. */
export const MovesByDragging: Story = {
    beforeEach: () => {
        reschedule.mockClear();
        open.mockClear();
    },
    play: async ({ canvas, canvasElement }) => {
        const item = canvas.getByRole('button', { name: /Movable/ });
        const box = item.getBoundingClientRect();
        const wednesday = canvasElement
            .querySelector<HTMLElement>('[data-day="2026-11-25"]')!
            .getBoundingClientRect();
        const from = { clientX: box.left + 10, clientY: box.top + 20 };
        await userEvent.pointer([
            { coords: from, keys: '[MouseLeft>]', target: item },
            {
                coords: { clientX: from.clientX, clientY: from.clientY + 30 },
                target: item,
            },
            {
                coords: {
                    clientX: wednesday.left + 10,
                    clientY: from.clientY + 72,
                },
                target: item,
            },
            { keys: '[/MouseLeft]', target: item },
        ]);
        await waitFor(() => expect(reschedule).toHaveBeenCalledOnce());
        await expect(rescheduledTo()).toBe('Wed 15:30 - Wed 16:30');
        // The release isn't a click: not opened.
        await expect(open).not.toHaveBeenCalled();
    },
    render: movableWeek,
};

/** Its bottom edge dragged down: it ends later, starting as before. */
export const ResizesTheEnd: Story = {
    beforeEach: () => reschedule.mockClear(),
    play: async ({ canvasElement }) => {
        const edge = canvasElement.querySelector<HTMLElement>(
            '[data-slot="calendar-item-resize-end"]',
        )!;
        const box = edge.getBoundingClientRect();
        const from = { clientX: box.left + 10, clientY: box.top + 2 };
        await userEvent.pointer([
            { coords: from, keys: '[MouseLeft>]', target: edge },
            {
                coords: { clientX: from.clientX, clientY: from.clientY + 36 },
                target: edge,
            },
            { keys: '[/MouseLeft]', target: edge },
        ]);
        await waitFor(() => expect(reschedule).toHaveBeenCalledOnce());
        await expect(rescheduledTo()).toBe('Tue 14:00 - Tue 15:45');
    },
    render: movableWeek,
};

/** Its top edge dragged past its end: it starts a quarter before it. */
export const ResizesTheStart: Story = {
    beforeEach: () => reschedule.mockClear(),
    play: async ({ canvasElement }) => {
        const edge = canvasElement.querySelector<HTMLElement>(
            '[data-slot="calendar-item-resize-start"]',
        )!;
        const box = edge.getBoundingClientRect();
        const from = { clientX: box.left + 10, clientY: box.top + 2 };
        await userEvent.pointer([
            { coords: from, keys: '[MouseLeft>]', target: edge },
            {
                coords: { clientX: from.clientX, clientY: from.clientY + 120 },
                target: edge,
            },
            { keys: '[/MouseLeft]', target: edge },
        ]);
        await waitFor(() => expect(reschedule).toHaveBeenCalledOnce());
        await expect(rescheduledTo()).toBe('Tue 14:45 - Tue 15:00');
    },
    render: movableWeek,
};

/** A click without dragging still opens it, moving nothing. */
export const ClickStillOpens: Story = {
    beforeEach: () => {
        reschedule.mockClear();
        open.mockClear();
    },
    play: async ({ canvas }) => {
        await userEvent.click(canvas.getByRole('button', { name: /Movable/ }));
        await expect(open).toHaveBeenCalledOnce();
        await expect(reschedule).not.toHaveBeenCalled();
    },
    render: movableWeek,
};

/** Tuesday and Wednesday, all day, which can be moved. */
const movableDays: ICalendarItem = {
    all_day: true,
    color: '#f59e0b',
    end: '2026-11-26T00:00:00Z',
    key: 'movable-days',
    kind: 'event',
    onOpen: open,
    onReschedule: reschedule,
    start: '2026-11-24T00:00:00Z',
    title: 'Trip',
};

const movableDaysWeek = () => {
    const { days } = viewRange('week', anchor, 1);
    return (
        <div style={{ display: 'flex', height: 600 }}>
            <CalendarWeekView
                days={days}
                hourHeight={48}
                items={[movableDays]}
            />
        </div>
    );
};

/** The days `reschedule` was last called with, its end excluded. */
const rescheduledDays = () => {
    const [start, end] = reschedule.mock.lastCall as [DateTime, DateTime];
    return `${start.toUTC().toISODate()} - ${end.toUTC().toISODate()}`;
};

/** A column's middle, in the hours: where a pointer goes over that day. */
const columnX = (root: HTMLElement, date: string) => {
    const box = root
        .querySelector<HTMLElement>(`[data-day="${date}"]`)!
        .getBoundingClientRect();
    return box.left + box.width / 2;
};

/** An all-day bar dragged two days on: moved by two days, whole. */
export const MovesAllDayByDragging: Story = {
    beforeEach: () => {
        reschedule.mockClear();
        open.mockClear();
    },
    play: async ({ canvas, canvasElement }) => {
        const item = canvas.getByRole('button', { name: /Trip/ });
        const box = item.getBoundingClientRect();
        const y = box.top + box.height / 2;
        await userEvent.pointer([
            {
                coords: {
                    clientX: columnX(canvasElement, '2026-11-24'),
                    clientY: y,
                },
                keys: '[MouseLeft>]',
                target: item,
            },
            {
                coords: {
                    clientX: columnX(canvasElement, '2026-11-25'),
                    clientY: y,
                },
                target: item,
            },
            {
                coords: {
                    clientX: columnX(canvasElement, '2026-11-26'),
                    clientY: y,
                },
                target: item,
            },
        ]);
        // Where it would go, shown meanwhile.
        await expect(
            canvasElement.querySelector(
                '[data-slot="calendar-week-moved-all-day"]',
            ),
        ).not.toBeNull();
        // Meanwhile, nothing else is selected or reacts.
        await expect(document.documentElement.dataset.calendarMoving).toBe(
            'grabbing',
        );
        // Released (user-event drops a release in a call of its own).
        window.dispatchEvent(new PointerEvent('pointerup'));
        await waitFor(() => expect(reschedule).toHaveBeenCalledOnce());
        await expect(rescheduledDays()).toBe('2026-11-26 - 2026-11-28');
        await waitFor(() =>
            expect(
                document.documentElement.dataset.calendarMoving,
            ).toBeUndefined(),
        );
        await expect(open).not.toHaveBeenCalled();
    },
    render: movableDaysWeek,
};

/** Its right edge dragged a day on: a day longer, starting as before. */
export const ResizesAllDayEnd: Story = {
    beforeEach: () => reschedule.mockClear(),
    play: async ({ canvasElement }) => {
        const edge = canvasElement.querySelector<HTMLElement>(
            '[data-slot="calendar-week-all-day"] [data-slot="calendar-item-resize-end"]',
        )!;
        const box = edge.getBoundingClientRect();
        const y = box.top + box.height / 2;
        await userEvent.pointer([
            {
                coords: { clientX: box.left + 2, clientY: y },
                keys: '[MouseLeft>]',
                target: edge,
            },
            {
                coords: {
                    clientX: columnX(canvasElement, '2026-11-26'),
                    clientY: y,
                },
                target: edge,
            },
            { keys: '[/MouseLeft]', target: edge },
        ]);
        await waitFor(() => expect(reschedule).toHaveBeenCalledOnce());
        await expect(rescheduledDays()).toBe('2026-11-24 - 2026-11-27');
    },
    render: movableDaysWeek,
};

/** Its left edge dragged past its last day: one day left, the last. */
export const ResizesAllDayStart: Story = {
    beforeEach: () => reschedule.mockClear(),
    play: async ({ canvasElement }) => {
        const edge = canvasElement.querySelector<HTMLElement>(
            '[data-slot="calendar-week-all-day"] [data-slot="calendar-item-resize-start"]',
        )!;
        const box = edge.getBoundingClientRect();
        const y = box.top + box.height / 2;
        await userEvent.pointer([
            {
                coords: { clientX: box.left + 2, clientY: y },
                keys: '[MouseLeft>]',
                target: edge,
            },
            {
                coords: {
                    clientX: columnX(canvasElement, '2026-11-27'),
                    clientY: y,
                },
                target: edge,
            },
            { keys: '[/MouseLeft]', target: edge },
        ]);
        await waitFor(() => expect(reschedule).toHaveBeenCalledOnce());
        await expect(rescheduledDays()).toBe('2026-11-25 - 2026-11-26');
    },
    render: movableDaysWeek,
};
