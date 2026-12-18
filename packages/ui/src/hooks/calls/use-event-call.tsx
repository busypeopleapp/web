import React from 'react';

import {
    type IEventCallTarget,
    isSameEventCall,
    readEventCallChange,
} from '@busypeople/lib/calendars/event-call';
import { describeError } from '@busypeople/lib/error/describe';
import type { CalendarsEventCallOutput as EventCall } from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/** Read again a bit after it opens or closes: clocks differ. */
const CLOCK_MARGIN_MS = 1_000;
/** The longest a timer waits (more overflows): no event stays open so. */
const MAX_WAIT_MS = 2 ** 31 - 1;

/**
 * The call of an event (`null`: none wanted), for its creator and the
 * people invited: read once, then when people come and go, when it opens or
 * closes, and after a reconnect. `null` until read, and without a call.
 */
export default function useEventCall(
    target: IEventCallTarget | null,
): EventCall | null {
    const { calendars: api } = useAPI();
    const { workspace } = useWorkspace();
    const { onConnected, subscribe } = useRealtime();
    const { getLogger } = useLogger();
    const workspaceId = workspace?.id;
    const event = target?.event;
    const occurrence = target?.occurrence;
    const [call, setCall] = React.useState<EventCall | null>(null);

    React.useEffect(() => {
        setCall(null);
        if (!workspaceId || !event) return;
        let cancelled = false;
        // The last read wins, not the last answer.
        let round = 0;
        let timer: ReturnType<typeof setTimeout> | undefined;
        const read = () => {
            const mine = ++round;
            const late = () => cancelled || mine !== round;
            api.calendarsEventsIdCallGet(workspaceId, event, occurrence)
                .then(({ data }) => {
                    if (late()) return;
                    setCall(data);
                    clearTimeout(timer);
                    if (data.state === 'over') return;
                    const next =
                        data.state === 'early' ? data.opens_at : data.closes_at;
                    const wait = Date.parse(next) - Date.now();
                    if (!Number.isFinite(wait) || wait > MAX_WAIT_MS) return;
                    timer = setTimeout(
                        read,
                        Math.max(0, wait) + CLOCK_MARGIN_MS,
                    );
                })
                .catch((err: unknown) => {
                    getLogger('@busypeople/ui/hooks/calls:event').debug(
                        'could not read the call of an event',
                        describeError(err),
                    );
                    // No call (any more), or not for the user.
                    if (!late()) setCall(null);
                });
        };
        read();
        const offFrames = subscribe((frame) => {
            if (
                frame.type !== 'calendar.event' ||
                frame.workspace !== workspaceId
            ) {
                return;
            }
            const change = readEventCallChange(frame.data);
            if (change && isSameEventCall(change, { event, occurrence })) {
                read();
            }
        });
        const offConnected = onConnected(({ reconnected }) => {
            if (reconnected) read();
        });
        return () => {
            cancelled = true;
            clearTimeout(timer);
            offFrames();
            offConnected();
        };
    }, [
        api,
        event,
        getLogger,
        occurrence,
        onConnected,
        subscribe,
        workspaceId,
    ]);

    return call;
}
