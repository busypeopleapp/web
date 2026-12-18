/**
 * The query keys asking for an event's dialog over the current page:
 * `?event=<id>&event_calendar=<calendar>`.
 */
export const EVENT_PEEK_KEY = 'event';
export const EVENT_PEEK_CALENDAR_KEY = 'event_calendar';

/**
 * A link opening an event's dialog on the page the user is on (`current`:
 * its path and query), in `calendar` when given (else its own).
 */
export function eventPeekHref(
    current: { pathname: string; search: string },
    event: string,
    calendar?: null | string,
): string {
    const params = new URLSearchParams(current.search);
    params.set(EVENT_PEEK_KEY, event);
    if (calendar) params.set(EVENT_PEEK_CALENDAR_KEY, calendar);
    else params.delete(EVENT_PEEK_CALENDAR_KEY);
    return `${current.pathname}?${params.toString()}`;
}
