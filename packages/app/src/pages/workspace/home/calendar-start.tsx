import * as React from 'react';
import { Link } from 'react-router';

import {
    EventDialog,
    type EventTarget,
} from '@busypeople/app/pages/workspace/calendar/event-dialog';
import { useSubscription } from '@busypeople/app/pages/workspace/calendar/use-subscription';
import { Button } from '@busypeople/ui/components/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useTimeZone from '@busypeople/ui/hooks/auth/use-time-zone';
import useCalendars from '@busypeople/ui/hooks/calendars/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { CalendarPlus, Check } from 'lucide-react';
import { DateTime } from 'luxon';
import { toast } from 'sonner';

/** How many shared calendars the card lists. */
const SHOWN_SHARED = 4;

/**
 * For a newcomer, whose calendar is still empty: how to plan with it (a
 * first event, made here), and the team's shared calendars to subscribe
 * to, which then show next to theirs. Nothing when calendars are off.
 */
export function CalendarStartCard() {
    const { __ } = useI18N();
    const zone = useTimeZone();
    const { calendars: api } = useAPI();
    const { workspace } = useWorkspace();
    const { calendars, enabled } = useCalendars();
    const [target, setTarget] = React.useState<EventTarget | null>(null);
    const [round, setRound] = React.useState(0);
    const subscription = useSubscription({
        onChanged: () => setRound((r) => r + 1),
        onError: (message) => toast.error(message),
    });
    const { data: shared } = useAPIQuery(
        () =>
            workspace && enabled
                ? api
                      .calendarsSharedGet(
                          workspace.id,
                          `items=0-${SHOWN_SHARED - 1}`,
                      )
                      .then((r) => ({ data: r.data.list }))
                : Promise.resolve({ data: null }),
        [api, enabled, /* effect dep */ round, workspace],
        '@busypeople/app/pages/workspace/home:shared-calendars',
    );
    if (!enabled) return null;

    const editable = calendars.filter((c) => c.can_edit);
    const mine = editable.find((c) => c.default) ?? editable[0];
    // A first event: the next full hour, half an hour long.
    const firstEvent = () => {
        const start = DateTime.now()
            .setZone(zone)
            .plus({ hours: 1 })
            .startOf('hour');
        setTarget({
            allDay: false,
            end: start.plus({ minutes: 30 }),
            kind: 'new',
            start,
        });
    };

    return (
        <Card className={cn('gap-3', 'min-w-0')}>
            <CardHeader>
                <CardTitle className={cn('text-base')}>
                    {__('Your calendar')}
                </CardTitle>
                <CardDescription>
                    {__(
                        'This is how you plan: make an event and invite teammates, and it shows in their calendars too, with an invitation to answer.',
                    )}
                </CardDescription>
            </CardHeader>
            <CardContent className={cn('flex', 'flex-col', 'gap-4')}>
                <div className={cn('flex', 'flex-wrap', 'gap-2')}>
                    {mine && (
                        <Button size="sm" onClick={firstEvent}>
                            <CalendarPlus />
                            {__('Make your first event')}
                        </Button>
                    )}
                    <Button asChild size="sm" variant="ghost">
                        <Link to="/calendar">{__('Open the calendar')}</Link>
                    </Button>
                </div>
                <div className={cn('flex', 'flex-col', 'gap-2')}>
                    <p className={cn('font-medium', 'text-sm')}>
                        {__('The team’s calendars')}
                    </p>
                    <p className={cn('text-muted-foreground', 'text-xs')}>
                        {__(
                            'Rooms, days off, releases… Subscribe to see their events next to yours.',
                        )}
                    </p>
                    {!shared ? (
                        <Skeleton className={cn('h-16', 'w-full')} />
                    ) : !shared.length ? (
                        <p className={cn('text-muted-foreground', 'text-sm')}>
                            {__('No shared calendars yet.')}
                        </p>
                    ) : (
                        <ul className={cn('flex', 'flex-col')}>
                            {shared.map((c) => (
                                <li
                                    className={cn(
                                        'flex',
                                        'gap-2',
                                        'items-center',
                                        'py-1',
                                        'text-sm',
                                    )}
                                    key={c.id}
                                >
                                    <span
                                        aria-hidden
                                        className={cn(
                                            'rounded-full',
                                            'shrink-0',
                                            'size-2.5',
                                        )}
                                        style={{
                                            backgroundColor:
                                                c.pref_color ||
                                                c.color ||
                                                'oklch(var(--muted-foreground))',
                                        }}
                                    />
                                    <span
                                        className={cn(
                                            'flex-1',
                                            'min-w-0',
                                            'truncate',
                                        )}
                                    >
                                        {c.name || __('Private calendar')}
                                    </span>
                                    {c.subscribed ? (
                                        <span
                                            className={cn(
                                                'flex',
                                                'gap-1',
                                                'items-center',
                                                'text-muted-foreground',
                                                'text-xs',
                                            )}
                                        >
                                            <Check
                                                aria-hidden
                                                className={cn('size-3.5')}
                                            />
                                            {__('Subscribed')}
                                        </span>
                                    ) : (
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            onClick={() =>
                                                subscription.subscribe(c.id)
                                            }
                                        >
                                            {__('Subscribe')}
                                        </Button>
                                    )}
                                </li>
                            ))}
                        </ul>
                    )}
                    <Button
                        asChild
                        className={cn('self-start')}
                        size="sm"
                        variant="ghost"
                    >
                        <Link to="/calendar/shared">
                            {__('All shared calendars')}
                        </Link>
                    </Button>
                </div>
            </CardContent>
            <EventDialog
                calendars={editable}
                defaultCalendar={mine?.id}
                target={target}
                onOpenChange={(open) => !open && setTarget(null)}
                onSaved={() => setTarget(null)}
            />
            {subscription.dialog}
        </Card>
    );
}
