import { DateTime } from '@busypeople/lib/time/types';

/**
 * When something due on a day is late: once that day is over, at the
 * midnight that ends it, in the reader's time zone (a due date is a day,
 * as the calendar shows it).
 */
export function overdueFrom(
    dueDate: string,
    zone?: DateTime['zone'] | string,
): DateTime {
    return DateTime.fromISO(dueDate, zone ? { zone } : {})
        .startOf('day')
        .plus({ days: 1 });
}

/** Whether something due on that day is late: the day is over. */
export function isPastDue(
    dueDate: null | string | undefined,
    now: DateTime = DateTime.now(),
): boolean {
    return !!dueDate && now >= overdueFrom(dueDate, now.zone);
}
