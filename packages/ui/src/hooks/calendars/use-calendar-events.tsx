import React from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import type { CalendarsOccurrenceOutput as Occurrence } from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useCalendars from '@busypeople/ui/hooks/calendars/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/** The occurrences of some calendars over a range, by calendar. */
interface IUseCalendarEvents {
    byCalendar: ReadonlyMap<string, Occurrence[]>;
    /** Calendars whose events couldn't be read. */
    failed: ReadonlySet<string>;
    loading: boolean;
    /** Read again (after a change made here). */
    refresh: () => void;
}

/**
 * The occurrences of the given calendars between `from` and `to` (RFC
 * 3339, at most 366 days apart), each calendar read on its own: again when
 * the range changes, when the calendar changes live, or on `refresh`.
 */
export default function useCalendarEvents(
    calendarIds: string[],
    from: string,
    to: string,
): IUseCalendarEvents {
    const { calendars: api } = useAPI();
    const { workspace } = useWorkspace();
    const { versions } = useCalendars();
    const { getLogger } = useLogger();
    const workspaceId = workspace?.id;
    const [byCalendar, setByCalendar] = React.useState<
        ReadonlyMap<string, Occurrence[]>
    >(new Map());
    const [failed, setFailed] = React.useState<ReadonlySet<string>>(new Set());
    const [pending, setPending] = React.useState(0);
    const [round, setRound] = React.useState(0);
    const refresh = React.useCallback(() => setRound((r) => r + 1), []);
    // Each calendar's key: read again when its range or version moves.
    const keys = calendarIds.map(
        (id) => `${id}|${from}|${to}|${versions.get(id) ?? 0}|${round}`,
    );
    const read = React.useRef(new Map<string, string>());

    React.useEffect(() => {
        if (!workspaceId) return;
        // Calendars no longer shown: dropped.
        setByCalendar((current) => {
            const next = new Map(
                [...current].filter(([id]) => calendarIds.includes(id)),
            );
            return next.size === current.size ? current : next;
        });
        for (const [i, id] of calendarIds.entries()) {
            const key = keys[i];
            if (read.current.get(id) === key) continue;
            read.current.set(id, key);
            setPending((n) => n + 1);
            api.calendarsIdEventsGet(workspaceId, id, from, to)
                .then((res) => {
                    if (read.current.get(id) !== key) return;
                    setByCalendar((current) =>
                        new Map(current).set(id, res.data.list),
                    );
                    setFailed((current) => {
                        if (!current.has(id)) return current;
                        const next = new Set(current);
                        next.delete(id);
                        return next;
                    });
                })
                .catch((err: unknown) => {
                    if (read.current.get(id) !== key) return;
                    getLogger('@busypeople/ui/hooks/calendars').debug(
                        'could not read a calendar’s events',
                        { calendar: id, ...describeError(err) },
                    );
                    setFailed((current) => new Set(current).add(id));
                })
                .finally(() => setPending((n) => n - 1));
        }
        for (const id of [...read.current.keys()]) {
            if (!calendarIds.includes(id)) read.current.delete(id);
        }
        // `keys` holds the ids, range and versions.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [api, getLogger, keys.join(','), workspaceId]);

    return { byCalendar, failed, loading: pending > 0, refresh };
}
