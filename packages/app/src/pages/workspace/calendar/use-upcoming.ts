import * as React from 'react';

import type { IPendingInvitation } from '@busypeople/app/pages/workspace/calendar/invitations-card';
import { usePendingInvitations } from '@busypeople/app/pages/workspace/calendar/use-pending-invitations';
import { compareStarts } from '@busypeople/lib/calendars/order';
import type {
    CalendarsCalendarOutput as Calendar,
    CalendarsOccurrenceOutput as Occurrence,
} from '@busypeople/server/client/api';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useCalendarEvents from '@busypeople/ui/hooks/calendars/use-calendar-events';
import useI18N from '@busypeople/ui/hooks/i18n/use';

import { DateTime } from 'luxon';

/** How many next events are listed. */
const NEXT_EVENTS = 10;
/** How far ahead they are looked for. */
const NEXT_DAYS = 30;

/** An occurrence with the calendar listing it. */
export interface IUpcoming {
    calendar: Calendar;
    o: Occurrence;
}

/**
 * What comes in some calendars, from this hour on (fixed while the page is
 * open) and for {@link NEXT_DAYS} days: the next events; and the
 * invitations waiting for an answer (see `usePendingInvitations`), listed
 * in the user's default calendar when among `calendars`.
 */
export function useUpcoming(calendars: Calendar[]) {
    const { __ } = useI18N();
    const { user } = useAuth();
    const [from] = React.useState(() => DateTime.now().startOf('hour'));
    const events = useCalendarEvents(
        calendars.map((c) => c.id),
        from.toUTC().toISO()!,
        from.plus({ days: NEXT_DAYS }).toUTC().toISO()!,
    );

    const titleOf = (o: Occurrence) =>
        !o.details
            ? __('Busy')
            : o.details.masked
              ? __('Private event')
              : o.details.title || __('(No title)');

    const upcoming = calendars
        .flatMap((calendar) =>
            (events.byCalendar.get(calendar.id) ?? []).map((o) => ({
                calendar,
                o,
            })),
        )
        .filter(({ o }) => DateTime.fromISO(o.end) > from)
        // Declined, or removed from the user's calendar: not coming.
        .filter(({ o }) => !(o.invitation && o.answer === 'declined'))
        .sort((a, b) => compareStarts(a.o, b.o));

    // Invitations waiting for an answer: listed in the user's default
    // calendar, where they land, when it's among `calendars`.
    const inbox = calendars.find(
        (c) => c.default && c.kind === 'personal' && c.owner === user?.id,
    );
    const invites = usePendingInvitations();
    const pending: IPendingInvitation[] = inbox
        ? invites.pending.map((o) => ({
              calendar: inbox,
              occurrence: o,
              title: titleOf(o),
          }))
        : [];

    return {
        loading: events.loading,
        next: upcoming.slice(0, NEXT_EVENTS) as IUpcoming[],
        pending,
        refresh: () => {
            events.refresh();
            invites.refresh();
        },
        titleOf,
    };
}
