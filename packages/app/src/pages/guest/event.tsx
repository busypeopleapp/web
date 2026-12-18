import * as React from 'react';

import { GuestFailureMessage } from '@busypeople/app/pages/guest/failure';
import InvalidLink from '@busypeople/app/pages/guest/invalid-link';
import { GuestLoading } from '@busypeople/app/pages/guest/loading';
import { useGuestLink } from '@busypeople/app/pages/guest/use-guest-link';
import { useRecurrenceText } from '@busypeople/app/pages/workspace/calendar/use-recurrence-text';
import { describeError } from '@busypeople/lib/error/describe';
import {
    guestFailure,
    type GuestFailure,
    isFinalGuestFailure,
} from '@busypeople/lib/guests/client';
import type { GuestEventOutput } from '@busypeople/server/client/api';
import { GuestEvent } from '@busypeople/ui/components/guest-event';
import useGuests from '@busypeople/ui/hooks/guests/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import type { IGuestAnswerValues } from '@busypeople/ui/lib/guest-answer-schema';

import { DateTime } from 'luxon';

/** What is known of the link's event: the event, or why not. */
interface ILoaded {
    event?: GuestEventOutput;
    failure?: GuestFailure;
    token: string;
}

/**
 * An event someone outside the workspace is invited to, from the links of
 * its mail (`/guest/event#t=<token>&a=yes`): they answer without an
 * account. Opening the link records nothing.
 */
const GuestEventPage = () => {
    const { __, locale } = useI18N();
    const { answer, token } = useGuestLink();
    const guests = useGuests();
    const { getLogger } = useLogger();
    const recurrenceText = useRecurrenceText();
    const [loaded, setLoaded] = React.useState<ILoaded | null>(null);
    const zone = React.useMemo(() => DateTime.local().zoneName, []);
    // The link shown now: an answer to another one changes nothing here.
    const tokenRef = React.useRef(token);
    React.useEffect(() => {
        tokenRef.current = token;
    }, [token]);

    const log = React.useCallback(
        (message: string, err: unknown) =>
            getLogger('@busypeople/app/pages/guest/event').debug(
                message,
                describeError(err),
            ),
        [getLogger],
    );

    const load = React.useCallback(
        async (from: string) => {
            let next: ILoaded;
            try {
                next = { event: await guests.getEvent(from), token: from };
            } catch (err) {
                log('could not read the event', err);
                next = { failure: guestFailure(err), token: from };
            }
            if (tokenRef.current === from) setLoaded(next);
        },
        [guests, log],
    );
    React.useEffect(() => {
        if (token) void load(token);
    }, [load, token]);

    if (!token) return <InvalidLink />;
    const current = loaded?.token === token ? loaded : null;
    if (!current) {
        return <GuestLoading />;
    }
    const { event, failure } = current;
    if (!event) {
        return (
            <GuestFailureMessage
                failure={failure ?? 'failed'}
                title={__('The event could not be loaded')}
                onRetry={() => {
                    setLoaded(null);
                    void load(token);
                }}
            />
        );
    }

    const send = async (
        values: IGuestAnswerValues,
    ): Promise<GuestFailure | null> => {
        try {
            const next = await guests.answerEvent(token, {
                ...values,
                revision: event.revision,
            });
            if (tokenRef.current === token) setLoaded({ event: next, token });
            return null;
        } catch (err) {
            log('could not send an answer', err);
            const why = guestFailure(err);
            // Changed, or no longer open: shown as it is now.
            if (why === 'changed' || why === 'closed') await load(token);
            else if (isFinalGuestFailure(why)) {
                setLoaded({ failure: why, token });
            }
            return why;
        }
    };

    return (
        <GuestEvent
            event={event}
            key={token}
            linkAnswer={answer}
            repeats={
                event.recurrence && event.start
                    ? recurrenceText(
                          event.recurrence,
                          DateTime.fromISO(event.start, {
                              zone: event.all_day ? 'utc' : zone,
                          }).setLocale(locale.luxonCode),
                      )
                    : undefined
            }
            zone={zone}
            onAnswer={send}
        />
    );
};

export default GuestEventPage;
