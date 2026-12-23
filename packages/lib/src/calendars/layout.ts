import { DateTime } from 'luxon';

/** What the layout needs of an occurrence. */
export interface IOccurrenceTimes {
    all_day: boolean;
    /** Excluded. RFC 3339. */
    end: string;
    start: string;
}

/**
 * An all-day occurrence's days, read as dates (midnight UTC on the
 * server), never converted to a time zone: the first and the last
 * (included), as ISO dates.
 */
export function allDayDates(o: IOccurrenceTimes): {
    first: string;
    last: string;
} {
    const start = DateTime.fromISO(o.start, { zone: 'utc' });
    const end = DateTime.fromISO(o.end, { zone: 'utc' });
    const last = end > start ? end.minus({ days: 1 }) : start;
    return { first: start.toISODate()!, last: last.toISODate()! };
}

/**
 * The whole day of a moment (a due date), in the reader's time zone, as an
 * all-day occurrence's times: its dates at midnight UTC, as
 * {@link allDayDates} reads them.
 */
export function wholeDay(
    moment: string,
    zone?: DateTime['zone'] | string,
): { end: string; start: string } {
    const day = DateTime.fromISO(moment, zone ? { zone } : {})
        .setZone('utc', { keepLocalTime: true })
        .startOf('day');
    return { end: day.plus({ days: 1 }).toISO()!, start: day.toISO()! };
}

/** A bar of all-day occurrence across some of the days shown. */
export interface IDaySpan<T> {
    /** Whether it goes on before the first day shown, or after the last. */
    continues: { after: boolean; before: boolean };
    item: T;
    /** The row it sits on, from 0, so bars don't overlap. */
    row: number;
    /** How many days it covers. */
    span: number;
    /** The index of its first day among the days shown. */
    start: number;
}

/**
 * All-day occurrences as bars over `days` (one week row): those with no
 * day shown left out (the server sends some around the range, for other
 * time zones), the longest first, each on the first row free.
 */
export function allDaySpans<T extends IOccurrenceTimes>(
    items: T[],
    days: DateTime[],
): IDaySpan<T>[] {
    const dates = days.map((d) => d.toISODate()!);
    if (!dates.length) return [];
    const firstShown = dates[0];
    const lastShown = dates[dates.length - 1];
    const spans = items
        .filter((o) => o.all_day)
        .map((item) => ({ item, ...allDayDates(item) }))
        .filter((o) => o.last >= firstShown && o.first <= lastShown)
        .map(({ first, item, last }) => {
            const start = Math.max(0, dates.indexOf(first));
            const endIndex =
                last > lastShown ? dates.length - 1 : dates.indexOf(last);
            return {
                continues: {
                    after: last > lastShown,
                    before: first < firstShown,
                },
                item,
                row: 0,
                span: endIndex - start + 1,
                start,
            };
        })
        .sort((a, b) => a.start - b.start || b.span - a.span);
    // Rows: each bar on the first whose days are free.
    const taken: boolean[][] = [];
    for (const s of spans) {
        let row = 0;
        while (taken[row]?.slice(s.start, s.start + s.span).some(Boolean)) {
            row++;
        }
        taken[row] ??= [];
        for (let i = s.start; i < s.start + s.span; i++) taken[row][i] = true;
        s.row = row;
    }
    return spans;
}

/** A timed occurrence's part on one day, and where it goes. */
export interface ITimedBlock<T> {
    /** Its column, from 0, among `columns` side by side. */
    column: number;
    columns: number;
    /** Minutes from the day's midnight; end excluded. */
    endMinute: number;
    item: T;
    startMinute: number;
}

/**
 * The timed occurrences of one local day, clipped to it, side by side
 * where they overlap: each group of overlapping blocks shares its width
 * in columns, each block in the first column free.
 */
export function layoutDay<T extends IOccurrenceTimes>(
    items: T[],
    day: DateTime,
): ITimedBlock<T>[] {
    const dayStart = day.startOf('day');
    const dayEnd = dayStart.plus({ days: 1 });
    const minutes = (t: DateTime) =>
        Math.round(t.diff(dayStart, 'minutes').minutes);
    const blocks = items
        .filter((o) => !o.all_day)
        .map((item) => ({
            end: DateTime.fromISO(item.end).setZone(day.zone),
            item,
            start: DateTime.fromISO(item.start).setZone(day.zone),
        }))
        .filter((o) => o.start < dayEnd && o.end > dayStart)
        .map(({ end, item, start }) => {
            const startMinute = Math.max(0, minutes(start));
            // At least 15 minutes high, to be seen and clicked.
            const endMinute = Math.min(
                minutes(dayEnd),
                Math.max(minutes(end), startMinute + 15),
            );
            return { column: 0, columns: 1, endMinute, item, startMinute };
        })
        .sort(
            (a, b) =>
                a.startMinute - b.startMinute || b.endMinute - a.endMinute,
        );
    // Groups of blocks overlapping each other, laid out together.
    let group: ITimedBlock<T>[] = [];
    let groupEnd = -1;
    const columnsEnd: number[] = [];
    const close = () => {
        for (const b of group) b.columns = columnsEnd.length;
        group = [];
        columnsEnd.length = 0;
    };
    for (const b of blocks) {
        if (b.startMinute >= groupEnd) close();
        let column = columnsEnd.findIndex((end) => end <= b.startMinute);
        if (column < 0) column = columnsEnd.length;
        columnsEnd[column] = b.endMinute;
        b.column = column;
        group.push(b);
        groupEnd = Math.max(groupEnd, b.endMinute);
    }
    close();
    return blocks;
}
