import { DateTime } from 'luxon';

/** A point of a selection: a day shown (its index) and a minute in it. */
export interface ISelectionPoint {
    day: number;
    minute: number;
}

/** A range selected over the days shown, start included, end excluded. */
export interface ISelection {
    end: ISelectionPoint;
    start: ISelectionPoint;
}

const DAY = 24 * 60;

/**
 * The range between two points dragged through, whichever way: from the
 * earlier to the later one plus a step (so the slot under the pointer is
 * in), within the days shown.
 *
 * @param step - The minutes the points snap to.
 * @param days - How many days are shown.
 */
export function selectionOf(
    a: ISelectionPoint,
    b: ISelectionPoint,
    step: number,
    days: number,
): ISelection {
    const at = (p: ISelectionPoint) => p.day * DAY + p.minute;
    const low = Math.min(at(a), at(b));
    const high = Math.min(days * DAY, Math.max(at(a), at(b)) + step);
    const point = (m: number) => {
        // An end at midnight stays the day before, at 24:00.
        const day = Math.min(Math.floor(m / DAY), days - 1);
        return { day, minute: m - day * DAY };
    };
    return { end: point(high), start: point(low) };
}

/**
 * The part of a selection on one day, in minutes from its midnight; null
 * when none.
 */
export function selectionOnDay(
    selection: ISelection,
    day: number,
): { end: number; start: number } | null {
    if (day < selection.start.day || day > selection.end.day) return null;
    const start = day === selection.start.day ? selection.start.minute : 0;
    const end = day === selection.end.day ? selection.end.minute : DAY;
    return end > start ? { end, start } : null;
}

/** How an event is dragged: moved whole, or by its start or its end. */
export type RescheduleMode = 'end' | 'move' | 'start';

/**
 * An event's new times once dragged by `minutes` (and `days` when moved
 * across days): moved whole, or its start or end alone, kept at least
 * `step` minutes long.
 */
export function rescheduled(
    start: DateTime,
    end: DateTime,
    mode: RescheduleMode,
    minutes: number,
    days: number,
    step: number,
): { end: DateTime; start: DateTime } {
    if (mode === 'move') {
        return {
            end: end.plus({ days, minutes }),
            start: start.plus({ days, minutes }),
        };
    }
    if (mode === 'start') {
        const latest = end.minus({ minutes: step });
        return { end, start: DateTime.min(start.plus({ minutes }), latest) };
    }
    const earliest = start.plus({ minutes: step });
    return { end: DateTime.max(end.plus({ minutes }), earliest), start };
}
