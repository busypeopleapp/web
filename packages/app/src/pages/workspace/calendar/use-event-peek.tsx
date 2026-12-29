import * as React from 'react';
import { useSearchParams } from 'react-router';

import {
    EventDialog,
    type EventTarget,
} from '@busypeople/app/pages/workspace/calendar/event-dialog';
import {
    EVENT_PEEK_CALENDAR_KEY,
    EVENT_PEEK_KEY,
} from '@busypeople/lib/calendars/event-peek';
import { describeError } from '@busypeople/lib/error/describe';
import {
    isForbiddenError,
    isNotFoundError,
} from '@busypeople/lib/error/service.error';
import type { CalendarsOccurrenceOutput as Occurrence } from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useCalendars from '@busypeople/ui/hooks/calendars/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

import { toast } from 'sonner';

/**
 * An event's dialog over any page: `?event=<id>&event_calendar=<calendar>`
 * in the URL (a calendar notification's link) opens it where the user is,
 * to answer an invitation or see the event, then leaves the URL as it was.
 * Without `event_calendar`, it shows as its own calendar does: to answer
 * for a guest, to change for whom may.
 */
export function useEventPeek(): React.ReactNode {
    const [params, setParams] = useSearchParams();
    const { calendars: api } = useAPI();
    const { calendars, refresh } = useCalendars();
    const { workspace } = useWorkspace();
    const { user } = useAuth();
    const { getLogger } = useLogger();
    const { __ } = useI18N();
    const [target, setTarget] = React.useState<EventTarget | null>(null);
    const workspaceId = workspace?.id;
    const eventId = params.get(EVENT_PEEK_KEY);
    const asked = params.get(EVENT_PEEK_CALENDAR_KEY);
    const inbox = calendars.find(
        (c) => c.default && c.kind === 'personal' && c.owner === user?.id,
    )?.id;

    React.useEffect(() => {
        if (!eventId || !workspaceId) return;
        // Asked once: the URL goes back as it was.
        setParams(
            (p) => {
                p.delete(EVENT_PEEK_KEY);
                p.delete(EVENT_PEEK_CALENDAR_KEY);
                return p;
            },
            { replace: true },
        );
        api.calendarsEventsIdGet(workspaceId, eventId)
            .then(({ data: event }) => {
                // Its own calendar, as the calendar shows it: a guest's
                // invitation reads only, with its answers.
                const calendar = asked ?? event.calendar;
                setTarget({
                    calendar,
                    kind: 'open',
                    // The event as a whole (its first occurrence for a
                    // series): the dialog reads the rest.
                    occurrence: {
                        all_day: event.all_day,
                        busy: event.busy,
                        calendar,
                        end: event.end,
                        event: event.id,
                        start: event.start,
                        status: event.status,
                    } as Occurrence,
                });
            })
            .catch((err: unknown) => {
                getLogger(
                    '@busypeople/app/pages/workspace/calendar:event-peek',
                ).debug('could not read the event', describeError(err));
                // Nothing would show otherwise, for a click on a link.
                toast.error(
                    isNotFoundError(err) || isForbiddenError(err)
                        ? __(
                              'This event was deleted, or you don’t have access to it.',
                          )
                        : __('The event could not be loaded.'),
                );
            });
        // Read when asked; the URL is cleared at once.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [eventId, workspaceId]);

    return (
        <EventDialog
            // All of them: its calendar named, even read-only.
            calendars={calendars}
            defaultCalendar={inbox}
            target={target}
            onOpenChange={(open) => !open && setTarget(null)}
            onSaved={refresh}
        />
    );
}
