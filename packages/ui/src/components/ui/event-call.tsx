import * as React from 'react';

import {
    type IEventCallTarget,
    isSameEventCall,
} from '@busypeople/lib/calendars/event-call';
import { callBots } from '@busypeople/lib/chats/call-bots';
import { callPeople } from '@busypeople/lib/chats/calls';
import { Button } from '@busypeople/ui/components/button';
import { CallBotLines } from '@busypeople/ui/components/call-bot-lines';
import useTimeZone from '@busypeople/ui/hooks/auth/use-time-zone';
import useCalls from '@busypeople/ui/hooks/calls/use';
import useCallBotActions from '@busypeople/ui/hooks/calls/use-call-bot-actions';
import useEventCall from '@busypeople/ui/hooks/calls/use-event-call';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useCallsClosed from '@busypeople/ui/hooks/work-hours/use-calls-closed';
import { cn } from '@busypeople/ui/lib/utils';

import { Video } from 'lucide-react';
import { DateTime } from 'luxon';

interface IEventCallProps {
    /** Into the call (or choosing the devices for it). */
    onJoin?: () => void;
    /** The user created the event. */
    organizer: boolean;
    /** Whose call: kept the same across renders. */
    target: IEventCallTarget;
    title: string;
}

/**
 * The call of a calendar event, for its creator and the people invited:
 * when it opens, who is in it, starting it or joining it. Nothing for an
 * event without a call.
 */
function EventCall({ onJoin, organizer, target, title }: IEventCallProps) {
    const { __, __n, locale } = useI18N();
    const zone = useTimeZone();
    const { active, joinEvent } = useCalls();
    const closed = useCallsClosed();
    const status = useEventCall(target);
    const { remove } = useCallBotActions();
    // Removed here: gone at once, before the call is read again.
    const [removed, setRemoved] = React.useState<readonly string[]>([]);
    if (!status) return null;

    const { call, state } = status;
    const inside = !!active?.event && isSameEventCall(active.event, target);
    const people = call ? callPeople(call).length : 0;
    const open = state === 'open' || state === 'ongoing';
    const text = (() => {
        if (inside) return __('You are in this call.');
        switch (state) {
            case 'early':
                return __(
                    'The call opens on %s.',
                    DateTime.fromISO(status.opens_at, { zone })
                        .setLocale(locale.luxonCode)
                        .toLocaleString(DateTime.DATETIME_MED),
                );
            case 'ongoing':
                return __n(
                    '%d person in the call',
                    '%d people in the call',
                    people,
                    people,
                );
            case 'over':
                return __('The call is over.');
            default:
                return __('Nobody is in the call yet.');
        }
    })();

    return (
        <section
            aria-label={__('Call')}
            className={cn('flex', 'flex-col', 'gap-2', 'text-sm')}
            data-slot="event-call"
            data-state={state}
        >
            <p
                className={cn('flex', 'gap-2', 'items-start')}
                // People come and go, and it opens, while it's shown.
                role="status"
            >
                <Video
                    aria-hidden
                    className={cn(
                        'mt-0.5',
                        'shrink-0',
                        'size-4',
                        'text-muted-foreground',
                    )}
                />
                <span>{text}</span>
            </p>
            {call && !inside && (
                <CallBotLines
                    bots={callBots(call).filter((b) => !removed.includes(b.id))}
                    onRemove={
                        call.can_remove_bot
                            ? (bot) =>
                                  void remove(
                                      { event: target },
                                      call.id,
                                      bot,
                                  ).then((done) => {
                                      if (done) {
                                          setRemoved((ids) => [...ids, bot.id]);
                                      }
                                  })
                            : undefined
                    }
                />
            )}
            {open && !inside && (
                <>
                    <Button
                        disabled={!!closed}
                        size="sm"
                        type="button"
                        onClick={() => {
                            onJoin?.();
                            void joinEvent(
                                { ...target, organizer, title },
                                call?.kind ?? 'video',
                            );
                        }}
                    >
                        <Video />
                        {state === 'ongoing'
                            ? __('Join the call')
                            : __('Start the call')}
                    </Button>
                    {closed && (
                        <p className={cn('text-muted-foreground', 'text-xs')}>
                            {closed}
                        </p>
                    )}
                </>
            )}
        </section>
    );
}

export { EventCall };
