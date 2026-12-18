import React from 'react';

import { onOutsideWorkHours } from '@busypeople/lib/work-hours/refusals';
import {
    DEFAULT_WORK_HOURS,
    isWorkingAt,
    nextChange,
    restricts,
    type WorkRestriction,
} from '@busypeople/lib/work-hours/schedule';
import { OutsideWorkHoursDialog } from '@busypeople/ui/components/outside-work-hours-dialog';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import WorkHoursContext, {
    type IWorkHoursValue,
} from '@busypeople/ui/hooks/work-hours/context';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

import { DateTime } from 'luxon';

/** The longest delay `setTimeout` takes (about 24.8 days). */
const MAX_DELAY = 2 ** 31 - 1;
/** Read again on focus at most this often: they rarely change. */
const FOCUS_READ_MS = 60 * 60 * 1000;

/**
 * Reads the current workspace's working hours (`GET /workspaces/work-hours`,
 * readable by every member) and provides what they refuse to the current
 * user right now through {@link WorkHoursContext}.
 *
 * - Recomputed when working hours start or end (a timer), and when the window
 *   regains focus; read again then if last read over an hour ago (no
 *   realtime frame tells about their changes, and they rarely change).
 * - Every request the server refuses outside working hours opens a dialog
 *   explaining it, and reads the hours again: the server is the authority.
 */
export default function WorkHoursProvider({
    children,
}: React.PropsWithChildren) {
    const { ready: apiReady, workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const { user } = useAuth();
    const { getLogger } = useLogger();

    const [hours, setHours] = React.useState(DEFAULT_WORK_HOURS);
    const [ready, setReady] = React.useState(false);
    const [version, setVersion] = React.useState(0);
    const [now, setNow] = React.useState(() => DateTime.now());
    const [refused, setRefused] = React.useState<{
        restriction: WorkRestriction | null;
    } | null>(null);

    const refresh = React.useCallback(() => {
        setVersion((v) => v + 1);
        setNow(DateTime.now());
    }, []);

    // When they were last read, so focus doesn't read them again soon.
    const readAt = React.useRef(0);
    const workspaceId = workspace?.id;
    React.useEffect(() => {
        if (!apiReady || !workspaceId) return;
        let cancelled = false;
        readAt.current = Date.now();
        api.workspacesWorkHoursGet(workspaceId)
            .then((res) => {
                if (cancelled) return;
                setHours(res.data);
                setReady(true);
            })
            .catch((err: Error) => {
                if (cancelled) return;
                // The HTTP layer already warned: keep what we have.
                getLogger('@busypeople/ui/hooks/work-hours').debug(
                    'working hours unavailable',
                    { message: err.message },
                );
                setReady(true);
            });
        return () => {
            cancelled = true;
        };
    }, [api, apiReady, getLogger, /* effect dep */ version, workspaceId]);

    // Focus: the clock moved on while hidden (always), and an admin may
    // have saved (read again once in a while). Focus and visibility often
    // come together: one read.
    React.useEffect(() => {
        const back = () => {
            setNow(DateTime.now());
            if (Date.now() - readAt.current > FOCUS_READ_MS) refresh();
        };
        const onFocus = () => back();
        const onVisible = () => {
            if (document.visibilityState === 'visible') back();
        };
        window.addEventListener('focus', onFocus);
        document.addEventListener('visibilitychange', onVisible);
        return () => {
            window.removeEventListener('focus', onFocus);
            document.removeEventListener('visibilitychange', onVisible);
        };
    }, [refresh]);

    React.useEffect(
        () =>
            onOutsideWorkHours((restriction) => {
                refresh();
                setRefused({ restriction });
            }),
        [refresh],
    );

    const isWorkingNow = isWorkingAt(hours, now);
    const change = React.useMemo(() => nextChange(hours, now), [hours, now]);

    // Wake up when working hours start or end (a little after, so the clock
    // is past the boundary).
    React.useEffect(() => {
        if (!change) return;
        const delay = Math.min(change.toMillis() - Date.now() + 500, MAX_DELAY);
        const timer = window.setTimeout(
            () => setNow(DateTime.now()),
            Math.max(delay, 0),
        );
        return () => window.clearTimeout(timer);
    }, [change]);

    const value = React.useMemo<IWorkHoursValue>(() => {
        const userId = user?.id;
        const applies = {
            calendar: restricts(hours, 'calendar', userId),
            calls: restricts(hours, 'calls', userId),
            chat: restricts(hours, 'chat', userId),
        };
        return {
            applies,
            hours,
            isExempt: userId !== undefined && hours.exempt.includes(userId),
            isWorkingNow,
            nextChange: change,
            ready,
            refresh,
            restricted: {
                calendar: applies.calendar && !isWorkingNow,
                calls: applies.calls && !isWorkingNow,
                chat: applies.chat && !isWorkingNow,
            },
        };
    }, [change, hours, isWorkingNow, ready, refresh, user?.id]);

    return (
        <WorkHoursContext.Provider value={value}>
            {children}
            <OutsideWorkHoursDialog
                hours={hours}
                nextChange={isWorkingNow ? null : change}
                open={refused !== null}
                restriction={refused?.restriction ?? null}
                onOpenChange={(open) => {
                    if (!open) setRefused(null);
                }}
            />
        </WorkHoursContext.Provider>
    );
}
