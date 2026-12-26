import * as React from 'react';

import {
    type Scope,
    ScopeDialog,
} from '@busypeople/app/pages/workspace/calendar/event-dialog';
import { shiftSeries } from '@busypeople/app/pages/workspace/calendar/schema';
import { isBookingConflict } from '@busypeople/lib/calendars/booking-conflict';
import { describeError } from '@busypeople/lib/error/describe';
import { getServiceError } from '@busypeople/lib/error/service.error';
import type {
    CalendarsCalendarOutput as Calendar,
    CalendarsOccurrenceOutput as Occurrence,
} from '@busypeople/server/client/api';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@busypeople/ui/components/alert-dialog';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

import type { DateTime } from 'luxon';

interface IMove {
    /** The calendar of the event. */
    calendar: Calendar;
    end: string;
    o: Occurrence;
    start: string;
    /** Guests were told already. */
    told?: boolean;
}

const iso = (d: DateTime) => d.toUTC().toISO({ suppressMilliseconds: true })!;

/** The same occurrence (its start as read). */
const same = (a: Occurrence, b: Occurrence) =>
    a.event === b.event &&
    a.recurrence_id === b.recurrence_id &&
    a.start === b.start;

/**
 * Moves an event, or its start or end, from outside its dialog (once
 * dragged in the views): saved like its dialog does, saying first that
 * guests are asked again, and asking which events of a series it reaches.
 * Meanwhile it shows where it goes (`placed`): until `data` is read again
 * once saved, back where it was if cancelled or refused. Render `dialogs`
 * once.
 */
export function useRescheduleEvent(
    onMoved: () => void,
    data: unknown,
    /** Whether an attendee is a bot: it isn't asked again. */
    isBot: (user: string) => boolean,
) {
    const { __ } = useI18N();
    const { calendars: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const [confirming, setConfirming] = React.useState<IMove | null>(null);
    const [scoping, setScoping] = React.useState<IMove | null>(null);
    const [error, setError] = React.useState<null | string>(null);
    const workspaceId = workspace?.id ?? '';
    // The occurrence moved, shown at its new times; `saved`: until read
    // again.
    const [placed, setPlaced] = React.useState<
        (IMove & { saved?: boolean }) | null
    >(null);
    const savedData = React.useRef<unknown>(null);
    React.useEffect(() => {
        if (placed?.saved && data !== savedData.current) setPlaced(null);
    }, [data, placed]);
    const saved = () => {
        savedData.current = data;
        setPlaced((p) => p && { ...p, saved: true });
        onMoved();
    };
    // Kept when a dialog closes because it goes on (Save).
    const goesOn = React.useRef(false);
    const cancel = () => {
        if (goesOn.current) {
            goesOn.current = false;
            return;
        }
        setPlaced(null);
    };

    const fail = (err: unknown, { calendar }: IMove) => {
        getLogger('@busypeople/app/pages/workspace/calendar:reschedule').debug(
            'could not move an event',
            describeError(err),
        );
        setPlaced(null);
        setError(
            isBookingConflict(err, calendar)
                ? __(
                      'Booking conflict: this calendar already has a busy event at that time.',
                  )
                : (getServiceError(err)?.message ??
                      __('The event could not be moved.')),
        );
    };

    const saveSeries = async ({ end, o, start }: IMove, scope: Scope) => {
        const series = o.series!;
        let times = { end, start };
        if (scope === 'all') {
            const head = (await api.calendarsEventsIdGet(workspaceId, series))
                .data;
            times = shiftSeries(head, o.start, times);
        }
        await api.calendarsEventsIdPatch(
            workspaceId,
            series,
            times,
            scope,
            scope === 'all' ? undefined : (o.recurrence_id ?? undefined),
        );
    };

    const move = (next: IMove) => {
        setPlaced(next);
        if (
            !next.told &&
            (next.o.details?.attendees?.some((a) => !isBot(a.user)) ||
                next.o.details?.external_attendees?.length)
        ) {
            setConfirming(next);
            return;
        }
        if (next.o.series) {
            setScoping(next);
            return;
        }
        api.calendarsEventsIdPatch(workspaceId, next.o.event, {
            end: next.end,
            start: next.start,
        }).then(saved, (err: unknown) => fail(err, next));
    };

    const dialogs = (
        <>
            <AlertDialog
                open={!!confirming}
                onOpenChange={(open) => {
                    if (open) return;
                    setConfirming(null);
                    cancel();
                }}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {__('Change the time?')}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {__('Attendees will be asked to answer again.')}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>{__('Cancel')}</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={() => {
                                const next = confirming;
                                setConfirming(null);
                                if (!next) return;
                                goesOn.current = true;
                                move({ ...next, told: true });
                            }}
                        >
                            {__('Save')}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            <ScopeDialog
                deleting={false}
                open={!!scoping}
                resets
                onChoose={(scope) => {
                    const next = scoping;
                    setScoping(null);
                    if (!next) return;
                    saveSeries(next, scope).then(saved, (err: unknown) =>
                        fail(err, next),
                    );
                }}
                onOpenChange={(open) => {
                    if (open) return;
                    setScoping(null);
                    setPlaced(null);
                }}
            />
            <AlertDialog
                open={!!error}
                onOpenChange={(open) => !open && setError(null)}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {__('The event could not be moved.')}
                        </AlertDialogTitle>
                        <AlertDialogDescription>{error}</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogAction>{__('OK')}</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );

    return {
        dialogs,
        move: (
            calendar: Calendar,
            o: Occurrence,
            start: DateTime,
            end: DateTime,
        ) => move({ calendar, end: iso(end), o, start: iso(start) }),
        /** Where an occurrence shows meanwhile, when being moved. */
        placed: (o: Occurrence) =>
            placed && same(placed.o, o)
                ? { end: placed.end, start: placed.start }
                : undefined,
    };
}
