import * as React from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import type { CalendarsOccurrenceOutput as Occurrence } from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

import { DateTime } from 'luxon';

/** How far ahead a repeating event's next occurrence is looked for. */
const AHEAD_DAYS = 366;

/**
 * The day an event link opens: `at` (an occurrence's day) when given,
 * else the event's start, or for a repeating event already started its
 * next occurrence. Null while reading it, today when it can't be read.
 */
export function useEventDay(
    calendar: string | undefined,
    event: string | undefined,
    at: null | string,
): DateTime | null {
    const { calendars: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const key = `${calendar}|${event}|${at}`;
    const [found, setFound] = React.useState<{
        day: DateTime;
        key: string;
    } | null>(null);
    const workspaceId = workspace?.id;

    React.useEffect(() => {
        if (!workspaceId || !calendar || !event) return;
        const given = at ? DateTime.fromISO(at) : null;
        if (given?.isValid) {
            setFound({ day: given, key });
            return;
        }
        let cancelled = false;
        const today = DateTime.now().startOf('day');
        const dayOf = (o: { all_day: boolean; start: string }) =>
            DateTime.fromISO(o.start, {
                zone: o.all_day ? 'utc' : undefined,
            }).setZone('local', { keepLocalTime: o.all_day });
        const read = async () => {
            const res = await api.calendarsEventsIdGet(workspaceId, event);
            const start = dayOf(res.data);
            if (!res.data.recurrence || start >= today) return start;
            const next = await api.calendarsIdEventsGet(
                workspaceId,
                calendar,
                today.toUTC().toISO(),
                today.plus({ days: AHEAD_DAYS }).toUTC().toISO(),
            );
            const occurrence = (next.data.list as Occurrence[]).find(
                (o) => o.event === event,
            );
            return occurrence ? dayOf(occurrence) : start;
        };
        read()
            .catch((err: unknown) => {
                getLogger(
                    '@busypeople/app/pages/workspace/calendar:link',
                ).debug('could not read a linked event', describeError(err));
                return today;
            })
            .then((day) => {
                if (!cancelled) setFound({ day: day.startOf('day'), key });
            });
        return () => {
            cancelled = true;
        };
    }, [api, at, calendar, event, getLogger, key, workspaceId]);

    return found?.key === key ? found.day : null;
}
