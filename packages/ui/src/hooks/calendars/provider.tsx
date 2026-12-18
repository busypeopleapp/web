import React from 'react';

import { readEventCallChange } from '@busypeople/lib/calendars/event-call';
import { describeError } from '@busypeople/lib/error/describe';
import type { CalendarsCalendarOutput as Calendar } from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import CalendarsContext, {
    type ICalendarsValue,
} from '@busypeople/ui/hooks/calendars/context';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/** A `calendar.event` frame's data: identifiers only. */
interface ICalendarFrame {
    calendar?: string;
    /** `attendees`: the people invited, whose calendars show it too. */
    data?: { attendees?: string[]; calendar?: string; event?: string };
    type?: string;
}

/**
 * The user's calendars, when the workspace turned calendars on: the list
 * (read once, again on live `calendar.*` changes and after a reconnect),
 * and a version per calendar moving on each live change to its events,
 * for the views to read them again. Nothing is read while off.
 */
export default function CalendarsProvider({
    children,
}: React.PropsWithChildren) {
    const { calendars: api } = useAPI();
    const { workspace } = useWorkspace();
    const { calendars: settings } = useWorkspaceSettings();
    const { onConnected, subscribe } = useRealtime();
    const { getLogger } = useLogger();
    const { user } = useAuth();
    const me = user?.id;
    const workspaceId = workspace?.id;
    const enabled = settings.enabled;
    const [calendars, setCalendars] = React.useState<Calendar[]>([]);
    const [loading, setLoading] = React.useState(false);
    const [failed, setFailed] = React.useState(false);
    const [round, setRound] = React.useState(0);
    const [versions, setVersions] = React.useState<ReadonlyMap<string, number>>(
        new Map(),
    );

    const refresh = React.useCallback(() => setRound((r) => r + 1), []);
    const bump = React.useCallback(
        (ids: string[]) =>
            setVersions((current) => {
                const next = new Map(current);
                for (const id of ids) next.set(id, (next.get(id) ?? 0) + 1);
                return next;
            }),
        [],
    );

    React.useEffect(() => {
        if (!enabled || !workspaceId) {
            setCalendars([]);
            return;
        }
        let cancelled = false;
        setLoading(true);
        api.calendarsGet(workspaceId)
            .then((res) => {
                if (cancelled) return;
                setCalendars(res.data.list);
                setFailed(false);
            })
            .catch((err: unknown) => {
                if (cancelled) return;
                getLogger('@busypeople/ui/hooks/calendars').debug(
                    'could not read the calendars',
                    describeError(err),
                );
                setFailed(true);
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [api, enabled, getLogger, /* effect dep */ round, workspaceId]);

    const calendarsRef = React.useRef(calendars);
    React.useEffect(() => {
        calendarsRef.current = calendars;
    }, [calendars]);

    // Live changes: identifiers only, read again through REST. An event
    // the user is invited to also shows in their default calendar.
    React.useEffect(() => {
        if (!enabled || !workspaceId) return;
        return subscribe((frame) => {
            if (
                frame.type !== 'calendar.event' ||
                frame.workspace !== workspaceId
            ) {
                return;
            }
            // A call's people coming and going change no event.
            if (readEventCallChange(frame.data)) return;
            const data = frame.data as ICalendarFrame | undefined;
            const calendar = data?.calendar ?? data?.data?.calendar;
            if (data?.type?.startsWith('calendar.')) refresh();
            const invited =
                !!me && !!data?.data?.attendees?.includes(me)
                    ? calendarsRef.current
                          .filter((c) => c.default && c.owner === me)
                          .map((c) => c.id)
                    : [];
            if (calendar || invited.length) {
                bump([...(calendar ? [calendar] : []), ...invited]);
            }
        });
    }, [bump, enabled, me, refresh, subscribe, workspaceId]);

    // Back after a drop: what was missed, read again.
    React.useEffect(
        () =>
            onConnected(({ reconnected }) => {
                if (!reconnected) return;
                refresh();
                bump(calendarsRef.current.map((c) => c.id));
            }),
        [bump, onConnected, refresh],
    );

    const touch = React.useCallback(
        () => bump(calendarsRef.current.map((c) => c.id)),
        [bump],
    );
    const value = React.useMemo<ICalendarsValue>(
        () => ({
            calendars,
            enabled,
            failed,
            loading,
            refresh,
            touch,
            versions,
        }),
        [calendars, enabled, failed, loading, refresh, touch, versions],
    );
    return (
        <CalendarsContext.Provider value={value}>
            {children}
        </CalendarsContext.Provider>
    );
}
