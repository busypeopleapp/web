import type { CalendarsCalendarOutput as Calendar } from '@busypeople/server/client/api';

import { DateTime } from 'luxon';

/**
 * Whether the user can subscribe to a calendar from a calendar app: their
 * own personal calendar, or a shared one they fully see (not busy slots
 * only). Project calendars: anyone reading the project, so not here.
 */
export function canExport(
    calendar: Pick<Calendar, 'access' | 'kind' | 'owner'>,
    me: string | undefined,
): boolean {
    if (calendar.kind === 'personal') return !!me && calendar.owner === me;
    return calendar.kind === 'shared' && calendar.access === 'full';
}

/**
 * The feed URL for calendar apps that subscribe from a link (Apple
 * Calendar, Outlook): `https://` and `http://` become `webcal://`.
 */
export function webcalURL(url: string): string {
    return url.replace(/^https?:\/\//i, 'webcal://');
}

/** A date as a day (`Nov 28, 2026`), in the user's language. */
export function formatDay(iso: string, luxonCode: string): string {
    return DateTime.fromISO(iso)
        .setLocale(luxonCode)
        .toLocaleString(DateTime.DATE_MED);
}
