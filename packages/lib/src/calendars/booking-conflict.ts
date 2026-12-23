import { isConflictError } from '@busypeople/lib/error/service.error';
import type { CalendarsCalendarOutput } from '@busypeople/server/client/api';

/**
 * Tells if saving an event was refused because its calendar, which takes
 * no double booking, already has a busy event at that time.
 *
 * The server says why in `details`, translated: the text can't be
 * recognized, so the conflict (409) is told by the calendar's option.
 *
 * @param error    - The caught error value.
 * @param calendar - The calendar the event was saved in, if known.
 */
export function isBookingConflict(
    error: unknown,
    calendar: Pick<CalendarsCalendarOutput, 'no_overlap'> | undefined,
): boolean {
    return !!calendar?.no_overlap && isConflictError(error);
}
