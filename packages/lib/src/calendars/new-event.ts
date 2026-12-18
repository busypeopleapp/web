import { DateTime } from 'luxon';

/** A new event asked for by a link: its times and its guests. */
export interface INewEventRequest {
    end: DateTime;
    /** Members invited. */
    guests: string[];
    start: DateTime;
}

/**
 * The link opening a new event from `start` to `end` with these guests:
 * `/calendar/new?new=<start>/<end>&with=<user>…`. It opens on the user's
 * calendar, at that week.
 */
export function newEventHref(
    start: DateTime,
    end: DateTime,
    guests: string[] = [],
): string {
    const params = new URLSearchParams();
    params.set('new', `${start.toUTC().toISO()}/${end.toUTC().toISO()}`);
    for (const guest of guests) params.append('with', guest);
    return `/calendar/new?${params.toString()}`;
}

/**
 * The new event a link's query asks for (`new` and `with`), or null when it
 * asks for none or a wrong one (unreadable times, an end not after the
 * start).
 */
export function readNewEvent(params: URLSearchParams): INewEventRequest | null {
    const [from, to, ...rest] = (params.get('new') ?? '').split('/');
    if (!from || !to || rest.length) return null;
    const start = DateTime.fromISO(from);
    const end = DateTime.fromISO(to);
    if (!start.isValid || !end.isValid || end <= start) return null;
    const guests = [...new Set(params.getAll('with').filter(Boolean))];
    return { end, guests, start };
}

/** The query keys of a new event's link, to remove once it's opened. */
export const NEW_EVENT_KEYS = ['new', 'with'] as const;
