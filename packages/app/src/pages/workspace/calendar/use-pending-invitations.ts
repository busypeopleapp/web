import * as React from 'react';

import { compareStarts } from '@busypeople/lib/calendars/order';
import { describeError } from '@busypeople/lib/error/describe';
import type { CalendarsOccurrenceOutput as Occurrence } from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useCalendars from '@busypeople/ui/hooks/calendars/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

import { DateTime } from 'luxon';

/**
 * How far invitations waiting for an answer are looked for, back and
 * ahead (a request covers 366 days at most).
 */
const INVITES_BACK = 180;
const INVITES_AHEAD = 366;

/**
 * Every hook's reader: a refresh (an answer given) reads them all again,
 * so the menu's count follows the home's list.
 */
const readers = new Set<() => void>();

/**
 * The invitations waiting for the user's answer, past ones too, from
 * {@link INVITES_BACK} days back to {@link INVITES_AHEAD} ahead: each
 * event once (a series by its first occurrence), by start. Read again when
 * a calendar changes (an invitation lands in the user's default calendar)
 * and on `refresh`, in every place that lists them. None while calendars are off or the user has no
 * default calendar.
 */
export function usePendingInvitations(): {
    pending: Occurrence[];
    refresh: () => void;
} {
    const { calendars: api } = useAPI();
    const { workspace } = useWorkspace();
    const { user } = useAuth();
    const { getLogger } = useLogger();
    const { calendars, enabled, versions } = useCalendars();
    const [from] = React.useState(() => DateTime.now().startOf('hour'));
    const inbox = calendars.find(
        (c) => c.default && c.kind === 'personal' && c.owner === user?.id,
    );
    const inboxId = enabled ? inbox?.id : undefined;
    const workspaceId = workspace?.id;
    const version = [...versions.values()].reduce((x, y) => x + y, 0);
    const [round, setRound] = React.useState(0);
    React.useEffect(() => {
        const read = () => setRound((r) => r + 1);
        readers.add(read);
        return () => {
            readers.delete(read);
        };
    }, []);
    const [waiting, setWaiting] = React.useState<Occurrence[]>([]);

    React.useEffect(() => {
        if (!workspaceId || !inboxId) {
            setWaiting([]);
            return;
        }
        let cancelled = false;
        const at = (d: DateTime) => d.toUTC().toISO()!;
        const read = (start: DateTime, end: DateTime) =>
            api
                .calendarsInvitationsGet(
                    workspaceId,
                    at(start),
                    at(end),
                    'needs_action',
                )
                .then((res) => res.data.list);
        Promise.all([
            read(from.minus({ days: INVITES_BACK }), from),
            read(from, from.plus({ days: INVITES_AHEAD })),
        ])
            .then(([before, after]) => {
                if (!cancelled) setWaiting([...before, ...after]);
            })
            .catch((err: unknown) =>
                getLogger(
                    '@busypeople/app/pages/workspace/calendar:invitations',
                ).debug('could not list invitations', describeError(err)),
            );
        return () => {
            cancelled = true;
        };
    }, [
        api,
        from,
        getLogger,
        inboxId,
        /* effect dep */ round,
        /* effect dep */ version,
        workspaceId,
    ]);

    const pending = React.useMemo(() => {
        const seen = new Set<string>();
        return [...waiting].sort(compareStarts).filter((o) => {
            const id = o.series ?? o.event;
            if (o.answer !== 'needs_action' || seen.has(id)) return false;
            seen.add(id);
            return true;
        });
    }, [waiting]);

    const refresh = React.useCallback(() => {
        for (const read of readers) read();
    }, []);
    return { pending, refresh };
}
