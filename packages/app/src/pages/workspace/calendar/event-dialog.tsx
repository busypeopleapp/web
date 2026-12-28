import * as React from 'react';
import { useForm, useWatch } from 'react-hook-form';

import { AnswerPanel } from '@busypeople/app/pages/workspace/calendar/answer-panel';
import { AttendeeList } from '@busypeople/app/pages/workspace/calendar/attendee-list';
import { FormDay } from '@busypeople/app/pages/workspace/calendar/form-day';
import { RepeatDialog } from '@busypeople/app/pages/workspace/calendar/repeat-dialog';
import {
    changesInvited,
    changesTimesOrRule,
    eventFormValues,
    eventSchema,
    eventTimes,
    externalInput,
    hasCall,
    type IEventFormValues,
    shiftSeries,
    toEventInput,
    withCall,
    withDraft,
} from '@busypeople/app/pages/workspace/calendar/schema';
import { useCalendarNames } from '@busypeople/app/pages/workspace/calendar/use-calendar-names';
import { useRecurrenceText } from '@busypeople/app/pages/workspace/calendar/use-recurrence-text';
import { isBookingConflict } from '@busypeople/lib/calendars/booking-conflict';
import {
    callJoiners,
    chooseJoiner,
} from '@busypeople/lib/calendars/event-call';
import {
    presetRecurrence,
    type RecurrencePreset,
} from '@busypeople/lib/calendars/recurrence';
import { describeError } from '@busypeople/lib/error/describe';
import {
    getServiceError,
    getServiceErrorCode,
} from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import { eventFits } from '@busypeople/lib/work-hours/schedule';
import type {
    CalendarsCalendarOutput as Calendar,
    CalendarsEventOutput as CalendarEvent,
    CalendarsOccurrenceOutput as Occurrence,
    CalendarsPatchEventInput,
} from '@busypeople/server/client/api';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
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
import { Button } from '@busypeople/ui/components/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import { EventBotField } from '@busypeople/ui/components/event-bot-field';
import {
    ExternalAttendeeList,
    ExternalAttendeesField,
} from '@busypeople/ui/components/external-attendees';
import {
    Form,
    FormField,
    FormInput,
    FormRootError,
    FormSelect,
    FormSubmit,
    FormSwitch,
    FormTextarea,
} from '@busypeople/ui/components/form';
import { Label } from '@busypeople/ui/components/label';
import {
    RadioGroup,
    RadioGroupItem,
} from '@busypeople/ui/components/radio-group';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@busypeople/ui/components/select';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import { ViaAppBadges } from '@busypeople/ui/components/via-app-badge';
import { WorkspaceUserPicker } from '@busypeople/ui/components/workspace-user-picker';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useTimeZone from '@busypeople/ui/hooks/auth/use-time-zone';
import useCalendars from '@busypeople/ui/hooks/calendars/use';
import useCallableBots from '@busypeople/ui/hooks/calls/use-callable-bots';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import {
    useMemberName,
    useMembers,
} from '@busypeople/ui/hooks/members/use-member';
import usePublicSettings from '@busypeople/ui/hooks/public-settings/use';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useBurst from '@busypeople/ui/hooks/realtime/use-burst';
import useMissedChanges from '@busypeople/ui/hooks/realtime/use-missed-changes';
import useWorkHours from '@busypeople/ui/hooks/work-hours/use';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { Lock } from 'lucide-react';
import { DateTime } from 'luxon';

/** What the dialog opens on: a new event, or an occurrence shown. */
export type EventTarget =
    | {
          allDay: boolean;
          end?: DateTime;
          /** Members invited from the start (a link asking for them). */
          guests?: string[];
          kind: 'new';
          start: DateTime;
      }
    | { calendar: string; kind: 'open'; occurrence: Occurrence };

/** Which events of a series a change or deletion reaches. */
export type Scope = 'all' | 'following' | 'one';

interface IEventDialogProps {
    calendars: Calendar[];
    /** A new event's calendar at first: the last used, else the default. */
    defaultCalendar?: string;
    onOpenChange: (open: boolean) => void;
    /** Something changed: the views read again. */
    onSaved: () => void;
    target: EventTarget | null;
}

/** Nobody invited by email: the same list at each render. */
const NOBODY: NonNullable<CalendarEvent['external_attendees']> = [];

const PRESETS: RecurrencePreset[] = [
    'none',
    'daily',
    'weekly',
    'weekdays',
    'monthly',
    'monthly-weekday',
    'yearly',
];

/** The browser's IANA time zone, sent with events. */
/**
 * Asks which events of a series a change or a deletion reaches: this one,
 * this and the following ones, or all of them (warning when changing all
 * would discard the occurrences changed one by one).
 */
export function ScopeDialog({
    callChanged = false,
    deleting,
    onChoose,
    onOpenChange,
    open,
    resets,
}: {
    /** Its call is added or removed: for a single event, it can't be. */
    callChanged?: boolean;
    deleting: boolean;
    onChoose: (scope: Scope) => void;
    onOpenChange: (open: boolean) => void;
    open: boolean;
    /** Changing all moves times or the rule. */
    resets: boolean;
}) {
    const { __ } = useI18N();
    const [scope, setScope] = React.useState<Scope>('one');
    React.useEffect(() => {
        if (open) setScope('one');
    }, [open]);
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className={cn('sm:max-w-sm')}>
                <DialogHeader>
                    <DialogTitle>
                        {deleting
                            ? __('Delete a repeating event')
                            : __('Change a repeating event')}
                    </DialogTitle>
                </DialogHeader>
                <RadioGroup
                    value={scope}
                    onValueChange={(v) => setScope(v as Scope)}
                >
                    {(
                        [
                            ['one', __('This event')],
                            ['following', __('This and following events')],
                            ['all', __('All events')],
                        ] as const
                    ).map(([value, label]) => (
                        <div
                            className={cn('flex', 'gap-2', 'items-center')}
                            key={value}
                        >
                            <RadioGroupItem
                                id={`scope-${value}`}
                                value={value}
                            />
                            <Label htmlFor={`scope-${value}`}>{label}</Label>
                        </div>
                    ))}
                </RadioGroup>
                {scope === 'one' && callChanged && !deleting && (
                    <Alert variant="warning">
                        <AlertDescription>
                            {__(
                                'A single event of a series can’t get or lose its call: that change is left out.',
                            )}
                        </AlertDescription>
                    </Alert>
                )}
                {scope === 'all' && resets && !deleting && (
                    <Alert variant="warning">
                        <AlertDescription>
                            {__(
                                'Changing the time or the repeat of all events discards the changes made to single events.',
                            )}
                        </AlertDescription>
                    </Alert>
                )}
                <DialogFooter>
                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => onOpenChange(false)}
                    >
                        {__('Cancel')}
                    </Button>
                    <Button
                        type="button"
                        variant={deleting ? 'destructive' : 'default'}
                        onClick={() => onChoose(scope)}
                    >
                        {deleting ? __('Delete') : __('Save')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

/**
 * Creates an event, or shows and changes one: its title, dates and times
 * (or all day), repeat, calendar (new ones), place, description, busy,
 * private and status. Read-only on a calendar the user can't edit, and
 * "Private event" for a private event they don't manage. A repeating
 * event's change or deletion asks which events it reaches.
 */
export function EventDialog({
    calendars,
    defaultCalendar,
    onOpenChange,
    onSaved,
    target,
}: IEventDialogProps) {
    const { __, __p, locale } = useI18N();
    const { touch } = useCalendars();
    const memberName = useMemberName();
    const lang = locale.luxonCode;
    const { calendars: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const logger = getLogger('@busypeople/app/pages/workspace/calendar:event');
    const workHours = useWorkHours();
    const zone = useTimeZone();
    const { mailingEnabled } = usePublicSettings();
    // Calls are a part of chats.
    const { chats: chatSettings, guests: guestSettings } =
        useWorkspaceSettings();
    const callsOn = chatSettings.enabled;
    const { user } = useAuth();
    const me = user?.id ?? '';
    const { subscribe } = useRealtime();
    const { workspaces: workspacesAPI } = useAPI();
    const recurrenceText = useRecurrenceText();
    // A read-only workspace: events are only read, invitations not answered.
    const { readOnly: workspaceReadOnly } = useWorkspaceState();
    const workspaceId = workspace?.id ?? '';
    const editable = calendars.filter((c) => c.can_edit);
    const { nameOf } = useCalendarNames(calendars);
    const [event, setEvent] = React.useState<CalendarEvent | null>(null);
    const [missing, setMissing] = React.useState(false);
    const [repeatOpen, setRepeatOpen] = React.useState(false);
    // A series' change or deletion waiting for its scope.
    const [asking, setAsking] = React.useState<null | {
        deleting: boolean;
        values?: IEventFormValues;
    }>(null);
    const initial = React.useRef<IEventFormValues | null>(null);
    // A change moving the times, waiting for the organizer's go: guests
    // will be asked again.
    const [confirming, setConfirming] = React.useState<IEventFormValues | null>(
        null,
    );

    // The attendees that are bots, as known when it's checked.
    const botsRef = React.useRef<ReadonlySet<string>>(new Set());
    const schema = React.useMemo(
        () =>
            eventSchema(
                {
                    endBeforeStart: __('The end must be after the start.'),
                    invalidEmail: (text) =>
                        __('%s is not a valid email address.', text),
                    tooMany: (max) => __('Invite %s people at most.', max),
                },
                (id) => botsRef.current.has(id),
            ),
        [__],
    );
    const form = useForm<IEventFormValues>({
        defaultValues: eventFormValues(
            { allDay: false, calendar: '', start: DateTime.now() },
            zone,
        ),
        resolver: zodResolver(schema),
    });

    const open = target !== null;
    const occurrence = target?.kind === 'open' ? target.occurrence : null;
    const calendarOf = (id?: string) => calendars.find((c) => c.id === id);
    const calendar =
        target?.kind === 'open' ? calendarOf(target.calendar) : undefined;
    const canEdit =
        !workspaceReadOnly && (target?.kind === 'new' || !!calendar?.can_edit);
    const series = occurrence?.series ?? null;
    // Who organizes it (its creator), and whether the user is a guest.
    const organizer = target?.kind === 'new' || event?.created_by === me;
    const invited =
        !organizer && !!event?.attendees?.some((a) => a.user === me);
    const people = useMembers(
        workspacesAPI,
        workspaceId,
        event?.created_by ? [event.created_by] : [],
    );
    const organizerName =
        event?.created_by &&
        (event.attendees?.length || event.external_attendees?.length)
            ? memberName(people[event.created_by])
            : null;

    // Someone answered: the guests' answers read again.
    const eventId = event?.id;
    const eventSeries = event?.series;
    const answered = useBurst(() => {
        if (!eventId || !workspaceId) return;
        api.calendarsEventsIdGet(workspaceId, eventId)
            .then((res) =>
                // Another one may be open by then.
                setEvent((e) => (e?.id === eventId ? res.data : e)),
            )
            .catch((err: unknown) =>
                getLogger(
                    '@busypeople/app/pages/workspace/calendar:event',
                ).debug('could not read an answered event', describeError(err)),
            );
    });
    useMissedChanges(answered);
    React.useEffect(() => {
        if (!eventId || !workspaceId) return;
        return subscribe((frame) => {
            const data = frame.data as
                { data?: { event?: string }; type?: string } | undefined;
            if (
                frame.type !== 'calendar.event' ||
                data?.type !== 'event.answered' ||
                (data.data?.event !== eventId &&
                    data.data?.event !== eventSeries)
            ) {
                return;
            }
            answered();
        });
    }, [answered, eventId, eventSeries, subscribe, workspaceId]);

    // The start last seen, to move the end along when the start moves.
    const lastStart = React.useRef<null | string>(null);
    /** Fills the form, its start then not a move of the previous one. */
    const load = (values: IEventFormValues) => {
        initial.current = values;
        lastStart.current = `${values.startDate}T${values.startTime}`;
        form.reset(values);
    };

    // Opened: a new event's values, or the event read.
    React.useEffect(() => {
        setEvent(null);
        setMissing(false);
        if (!target) return;
        if (target.kind === 'new') {
            const values = eventFormValues(
                {
                    allDay: target.allDay,
                    calendar:
                        defaultCalendar && calendarOf(defaultCalendar)?.can_edit
                            ? defaultCalendar
                            : (editable[0]?.id ?? ''),
                    end: target.end,
                    guests: target.guests,
                    start: target.start,
                },
                zone,
            );
            load(values);
            return;
        }
        let cancelled = false;
        api.calendarsEventsIdGet(workspaceId, target.occurrence.event)
            .then((res) => {
                if (cancelled) return;
                setEvent(res.data);
                const values = eventFormValues(
                    {
                        calendar: target.calendar,
                        event: res.data,
                        occurrence: target.occurrence,
                    },
                    zone,
                );
                load(values);
            })
            .catch((err: unknown) => {
                if (cancelled) return;
                logger.debug('could not read an event', describeError(err));
                setMissing(true);
            });
        return () => {
            cancelled = true;
        };
        // Opened on a target: read once.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [target]);

    // The start moved: the end keeps the length.
    const allDay = useWatch({ control: form.control, name: 'allDay' });
    const startDate = useWatch({ control: form.control, name: 'startDate' });
    const startTime = useWatch({ control: form.control, name: 'startTime' });
    const recurrence = useWatch({ control: form.control, name: 'recurrence' });
    const external = useWatch({ control: form.control, name: 'external' });
    const busy = useWatch({ control: form.control, name: 'busy' });
    const call = useWatch({ control: form.control, name: 'call' });
    const joiners = useWatch({ control: form.control, name: 'joiners' });
    // The bots of the event: attendees that are nobody, and answer nothing.
    const attendees = useWatch({ control: form.control, name: 'attendees' });
    const { bots: callable } = useCallableBots(open && organizer && call);
    const attending = useMembers(workspacesAPI, workspaceId, attendees);
    const bots = attendees.filter(
        (id) =>
            attending[id]?.kind === 'bot' ||
            callable?.some((b) => b.user_id === id),
    );
    React.useEffect(() => {
        botsRef.current = new Set(bots);
    });
    React.useEffect(() => {
        const now = `${startDate}T${startTime}`;
        const before = lastStart.current;
        lastStart.current = now;
        if (!before || before === now) return;
        const moved = DateTime.fromISO(now).diff(DateTime.fromISO(before));
        if (!moved.isValid) return;
        const { endDate, endTime } = form.getValues();
        const end = DateTime.fromISO(`${endDate}T${endTime}`).plus(moved);
        if (!end.isValid) return;
        form.setValue('endDate', end.toISODate()!);
        form.setValue('endTime', end.toFormat('HH:mm'));
    }, [form, startDate, startTime]);
    // All day: free unless said otherwise.
    React.useEffect(() => {
        if (!form.getFieldState('busy').isDirty) {
            form.setValue('busy', !allDay);
        }
    }, [allDay, form]);

    const start = DateTime.fromISO(
        `${startDate}T${allDay ? '00:00' : startTime}`,
        { zone: zone },
    );

    // Created, or its times changed, outside working hours: refused.
    const endDate = useWatch({ control: form.control, name: 'endDate' });
    const endTime = useWatch({ control: form.control, name: 'endTime' });
    const { dirtyFields } = form.formState;
    const timesChanged =
        target?.kind === 'new' ||
        !!dirtyFields.allDay ||
        !!dirtyFields.startDate ||
        !!dirtyFields.startTime ||
        !!dirtyFields.endDate ||
        !!dirtyFields.endTime;
    const outsideWorkHours = (() => {
        if (!workHours.applies.calendar || !timesChanged || allDay) {
            return false;
        }
        const from = DateTime.fromISO(`${startDate}T${startTime}`, {
            zone: zone,
        });
        const to = DateTime.fromISO(`${endDate}T${endTime}`, { zone: zone });
        if (!from.isValid || !to.isValid || to <= from) return false;
        // A repeating event: its first occurrence, the one edited here.
        return !eventFits(workHours.hours, from, to, false);
    })();

    // Brought into view: saved with Enter, the form may be scrolled away
    // from its error, shown next to Save.
    const rootError = form.formState.errors.root;
    const rootErrorRef = React.useRef<HTMLDivElement>(null);
    React.useEffect(() => {
        if (rootError) {
            rootErrorRef.current?.scrollIntoView({ block: 'nearest' });
        }
    }, [rootError]);

    const fail = (err: unknown) => {
        logger.debug('an event change failed', describeError(err));
        if (isBookingConflict(err, calendarOf(form.getValues('calendar')))) {
            form.setError('root', {
                message: __(
                    'Booking conflict: this calendar already has a busy event at that time.',
                ),
            });
            return;
        }
        const handled = setServiceErrors(form, err, {
            fields: { external_attendees: 'externalDraft' },
        });
        if (!handled) {
            form.setError('root', {
                message: __('The event could not be saved.'),
            });
        } else if (
            getServiceError(err)?.fields?.external_attendees ||
            getServiceErrorCode(err) === 'EventBotLimit'
        ) {
            // Said on the field: enough.
            form.clearErrors('root');
        }
    };

    // A change made here: the caller's views, and every other list of
    // events on the page (the next events, another calendar's grid…).
    const changed = () => {
        onSaved();
        touch();
    };
    const done = () => {
        changed();
        onOpenChange(false);
    };

    // Who is invited goes with a change only when the organizer changed it
    // (and for a series, only for all its events).
    const withInvited = (
        input: CalendarsPatchEventInput,
        values: IEventFormValues,
        whole: boolean,
    ) => {
        const before = initial.current;
        const may = whole && organizer && !!before;
        if (!may || !changesInvited('attendees', before, values)) {
            delete input.attendees;
        }
        if (may && changesInvited('external', before, values)) {
            input.external_attendees = externalInput(values);
        } else {
            delete input.external_attendees;
        }
        return input;
    };

    // A change to a series, once its scope is known.
    const saveSeries = async (values: IEventFormValues, scope: Scope) => {
        if (!occurrence || !series) return;
        const input = withInvited(
            toEventInput(values, zone),
            values,
            scope === 'all',
        );
        if (scope === 'all') {
            const before = initial.current;
            if (before && !changesTimesOrRule(before, values)) {
                // The times stay the series' own.
                delete input.start;
                delete input.end;
                delete input.all_day;
            } else {
                const head = (
                    await api.calendarsEventsIdGet(workspaceId, series)
                ).data;
                Object.assign(
                    input,
                    shiftSeries(
                        head,
                        occurrence.start,
                        eventTimes(values, zone),
                    ),
                );
            }
        }
        await api.calendarsEventsIdPatch(
            workspaceId,
            series,
            withCall(input, initial.current, values, scope === 'one'),
            scope,
            scope === 'all'
                ? undefined
                : (occurrence.recurrence_id ?? undefined),
        );
    };

    const onSubmit = (submitted: IEventFormValues) => {
        // Addresses typed but not added: in the list, saved with it.
        const values = withDraft(submitted);
        form.setValue('external', values.external, { shouldDirty: true });
        form.setValue('externalDraft', '');
        // Moving an event asks those invited again: said first.
        if (
            organizer &&
            target?.kind === 'open' &&
            initial.current &&
            initial.current.attendees.filter((id) => !botsRef.current.has(id))
                .length +
                initial.current.external.length >
                0 &&
            changesTimesOrRule(initial.current, values)
        ) {
            setConfirming(values);
            return;
        }
        return save(values);
    };

    // Puts the addresses typed in the list, once valid.
    const addExternal = async () => {
        if (!(await form.trigger('externalDraft'))) return;
        const next = withDraft(form.getValues());
        form.setValue('external', next.external, { shouldDirty: true });
        form.setValue('externalDraft', '');
    };
    const removeExternal = (email: string) => {
        form.setValue(
            'external',
            form.getValues('external').filter((e) => e !== email),
            { shouldDirty: true },
        );
        // Said of one of them, maybe this one: checked again when saved.
        form.clearErrors(['attendees', 'externalDraft']);
    };
    const setJoins = (email: string, joins: boolean) =>
        form.setValue(
            'joiners',
            chooseJoiner(
                form.getValues('external'),
                form.getValues('joiners'),
                email,
                joins,
            ),
            { shouldDirty: true },
        );
    const inviteMember = (id: string) => {
        const ids = form.getValues('attendees');
        if (id === me || ids.includes(id)) return;
        form.setValue('attendees', [...ids, id], { shouldDirty: true });
    };

    const save = async (values: IEventFormValues) => {
        try {
            if (target?.kind === 'new') {
                await api.calendarsIdEventsPost(
                    workspaceId,
                    values.calendar,
                    toEventInput(values, zone),
                );
            } else if (series) {
                setAsking({ deleting: false, values });
                return;
            } else if (event) {
                await api.calendarsEventsIdPatch(
                    workspaceId,
                    event.id,
                    withCall(
                        withInvited(toEventInput(values, zone), values, true),
                        initial.current,
                        values,
                    ),
                );
            }
            done();
        } catch (err) {
            fail(err);
        }
    };

    const remove = async (scope?: Scope) => {
        try {
            if (series && occurrence) {
                await api.calendarsEventsIdDelete(
                    workspaceId,
                    series,
                    scope,
                    scope === 'all'
                        ? undefined
                        : (occurrence.recurrence_id ?? undefined),
                );
            } else if (event) {
                await api.calendarsEventsIdDelete(workspaceId, event.id);
            }
            done();
        } catch (err) {
            fail(err);
        }
    };

    const onScope = (scope: Scope) => {
        const pending = asking;
        setAsking(null);
        if (!pending) return;
        if (pending.deleting) {
            void remove(scope);
            return;
        }
        if (pending.values) {
            saveSeries(pending.values, scope).then(done, fail);
        }
    };

    // The repeat choices for the start's date, and the rule now if custom.
    const presetOptions = PRESETS.map((p) => ({
        label: recurrenceText(presetRecurrence(p, start), start),
        value: presetRecurrence(p, start),
    }));
    const custom =
        recurrence && !presetOptions.some((o) => o.value === recurrence);
    const CUSTOM = '__custom';
    // No rule, in the select: it shows nothing for an empty value.
    const NO_REPEAT = '__none';

    const when = (() => {
        if (!occurrence) return '';
        const s = DateTime.fromISO(occurrence.start, {
            zone: occurrence.all_day ? 'utc' : zone,
        }).setLocale(lang);
        const e = DateTime.fromISO(occurrence.end, {
            zone: occurrence.all_day ? 'utc' : zone,
        }).setLocale(lang);
        if (occurrence.all_day) {
            // Its days: the end is the day after the last.
            const last = e.minus({ days: 1 });
            return last > s
                ? `${s.toLocaleString(DateTime.DATE_MED_WITH_WEEKDAY)} – ${last.toLocaleString(DateTime.DATE_MED_WITH_WEEKDAY)}`
                : s.toLocaleString(DateTime.DATE_HUGE);
        }
        return `${s.toLocaleString(DateTime.DATETIME_MED)} – ${e.toLocaleString(DateTime.TIME_SIMPLE)}`;
    })();

    const hasAttendees =
        !!event?.attendees?.length || !!event?.external_attendees?.length;
    const readOnly = target?.kind === 'open' && (!canEdit || event?.masked);

    return (
        <>
            <Dialog open={open} onOpenChange={onOpenChange}>
                <DialogContent
                    className={cn(
                        'max-h-[calc(100dvh-2rem)]',
                        'overflow-y-auto',
                        'sm:max-w-lg',
                    )}
                    data-slot="event-dialog"
                >
                    <DialogHeader>
                        <DialogTitle>
                            {target?.kind === 'new'
                                ? __('New event')
                                : event?.masked
                                  ? __('Private event')
                                  : (event?.title ?? __('Event'))}
                        </DialogTitle>
                        {target?.kind === 'open' && (
                            <DialogDescription>{when}</DialogDescription>
                        )}
                    </DialogHeader>
                    {missing ? (
                        <Alert>
                            <AlertDescription>
                                {__('This event is no longer available.')}
                            </AlertDescription>
                        </Alert>
                    ) : target?.kind === 'open' && !event ? (
                        <Skeleton className={cn('h-40', 'w-full')} />
                    ) : readOnly ? (
                        <div
                            className={cn(
                                'flex',
                                'flex-col',
                                'gap-3',
                                'text-sm',
                            )}
                        >
                            {event?.masked ? (
                                <p
                                    className={cn(
                                        'flex',
                                        'gap-2',
                                        'items-center',
                                        'text-muted-foreground',
                                    )}
                                >
                                    <Lock className={cn('size-4')} />
                                    {__('Only its time is shared with you.')}
                                </p>
                            ) : (
                                <>
                                    {event?.recurrence && (
                                        <p>
                                            {recurrenceText(
                                                event.recurrence,
                                                start,
                                            )}
                                        </p>
                                    )}
                                    {event?.location && <p>{event.location}</p>}
                                    {event?.description && (
                                        <p
                                            className={cn(
                                                'whitespace-pre-wrap',
                                            )}
                                        >
                                            {event.description}
                                        </p>
                                    )}
                                    {calendar && (
                                        <p
                                            className={cn(
                                                'text-muted-foreground',
                                            )}
                                        >
                                            {nameOf(calendar)}
                                        </p>
                                    )}
                                </>
                            )}
                            {organizerName && (
                                <p className={cn('text-muted-foreground')}>
                                    {__('Organised by %s', organizerName)}
                                    <ViaAppBadges
                                        className={cn('ml-1.5')}
                                        created={event?.created_via_app}
                                        updated={event?.updated_via_app}
                                    />
                                </p>
                            )}
                            {invited && event && !workspaceReadOnly && (
                                <AnswerPanel
                                    event={event}
                                    me={me}
                                    occurrence={occurrence}
                                    onAnswered={(next) => {
                                        setEvent(next);
                                        changed();
                                    }}
                                    onRemoved={done}
                                />
                            )}
                            {hasAttendees && (
                                <section
                                    className={cn('flex', 'flex-col', 'gap-2')}
                                >
                                    <h3 className={cn('font-medium')}>
                                        {__('Attendees')}
                                    </h3>
                                    <AttendeeList
                                        event={event}
                                        occurrence={occurrence?.recurrence_id}
                                        users={(event?.attendees ?? []).map(
                                            (a) => a.user,
                                        )}
                                    />
                                    <ExternalAttendeeList
                                        attendees={
                                            event?.external_attendees ?? []
                                        }
                                    />
                                </section>
                            )}
                        </div>
                    ) : (
                        <Form
                            className={cn('flex', 'flex-col', 'gap-4')}
                            form={form}
                            onSubmit={onSubmit}
                        >
                            <FormInput
                                control={form.control}
                                label={__p('calendar-event', 'Title')}
                                name="title"
                                required
                            />
                            <FormSwitch
                                control={form.control}
                                label={__('All day')}
                                name="allDay"
                            />
                            {allDay ? (
                                // Its days, the last included: no times.
                                <div
                                    className={cn(
                                        'gap-3',
                                        'grid',
                                        'grid-cols-2',
                                    )}
                                >
                                    <FormDay
                                        control={form.control}
                                        label={__p('calendar-event', 'From')}
                                        name="startDate"
                                        required
                                    />
                                    <FormDay
                                        control={form.control}
                                        label={__p('calendar-event', 'To')}
                                        name="endDate"
                                        required
                                    />
                                </div>
                            ) : (
                                <div
                                    className={cn(
                                        'gap-3',
                                        'grid',
                                        'grid-cols-2',
                                    )}
                                >
                                    <FormDay
                                        control={form.control}
                                        label={__('Starts')}
                                        name="startDate"
                                        required
                                    />
                                    <FormInput
                                        control={form.control}
                                        label={__('At')}
                                        name="startTime"
                                        required
                                        type="time"
                                    />
                                    <FormDay
                                        control={form.control}
                                        label={__('Ends')}
                                        name="endDate"
                                        required
                                    />
                                    <FormInput
                                        control={form.control}
                                        label={__('At')}
                                        name="endTime"
                                        required
                                        type="time"
                                    />
                                </div>
                            )}
                            <FormField
                                control={form.control}
                                label={__('Repeat')}
                                name="recurrence"
                            >
                                {({ field, id }) => (
                                    <Select
                                        value={field.value || NO_REPEAT}
                                        onValueChange={(v) =>
                                            v === CUSTOM
                                                ? setRepeatOpen(true)
                                                : field.onChange(
                                                      v === NO_REPEAT ? '' : v,
                                                  )
                                        }
                                    >
                                        <SelectTrigger
                                            className={cn('w-full')}
                                            id={id}
                                        >
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {presetOptions.map((o) => (
                                                <SelectItem
                                                    key={o.value || NO_REPEAT}
                                                    value={o.value || NO_REPEAT}
                                                >
                                                    {o.label}
                                                </SelectItem>
                                            ))}
                                            {custom && (
                                                <SelectItem value={recurrence}>
                                                    {recurrenceText(
                                                        recurrence,
                                                        start,
                                                    )}
                                                </SelectItem>
                                            )}
                                            <SelectItem value={CUSTOM}>
                                                {__('Custom…')}
                                            </SelectItem>
                                        </SelectContent>
                                    </Select>
                                )}
                            </FormField>
                            {target?.kind === 'new' && (
                                <FormSelect
                                    control={form.control}
                                    label={__('Calendar')}
                                    name="calendar"
                                    options={editable.map((c) => ({
                                        label: nameOf(c),
                                        value: c.id,
                                    }))}
                                />
                            )}
                            <FormInput
                                control={form.control}
                                label={__('Location')}
                                name="location"
                            />
                            {(callsOn || call) && !allDay && (
                                <FormSwitch
                                    control={form.control}
                                    description={
                                        recurrence
                                            ? __(
                                                  'The people invited join it from the event, from 15 minutes before it starts. Each event of the series has its own.',
                                              )
                                            : __(
                                                  'The people invited join it from the event, from 15 minutes before it starts.',
                                              )
                                    }
                                    label={__('Add a call')}
                                    name="call"
                                />
                            )}
                            <FormTextarea
                                control={form.control}
                                label={__('Description')}
                                name="description"
                            />
                            {organizerName && !organizer && (
                                <p
                                    className={cn(
                                        'text-muted-foreground',
                                        'text-sm',
                                    )}
                                >
                                    {__('Organised by %s', organizerName)}
                                </p>
                            )}
                            {organizer ? (
                                <>
                                    <FormField
                                        control={form.control}
                                        description={
                                            series
                                                ? __(
                                                      'Attendee changes apply to all the events of the series.',
                                                  )
                                                : undefined
                                        }
                                        label={__('Attendees')}
                                        name="attendees"
                                    >
                                        {({ field, id }) => (
                                            <div
                                                className={cn(
                                                    'flex',
                                                    'flex-col',
                                                    'gap-2',
                                                )}
                                            >
                                                <WorkspaceUserPicker
                                                    exclude={[
                                                        ...(field.value as string[]),
                                                        me,
                                                    ]}
                                                    id={id}
                                                    kind="person"
                                                    placeholder={__(
                                                        'Invite a member',
                                                    )}
                                                    onPicked={(m) =>
                                                        inviteMember(m.user_id)
                                                    }
                                                />
                                                <AttendeeList
                                                    event={event}
                                                    occurrence={
                                                        occurrence?.recurrence_id
                                                    }
                                                    users={
                                                        field.value as string[]
                                                    }
                                                    onRemove={(u) =>
                                                        field.onChange(
                                                            (
                                                                field.value as string[]
                                                            ).filter(
                                                                (x) => x !== u,
                                                            ),
                                                        )
                                                    }
                                                />
                                                <EventBotField
                                                    bots={callable ?? []}
                                                    chosen={bots.length > 0}
                                                    hasCall={call && !allDay}
                                                    onPick={inviteMember}
                                                />
                                            </div>
                                        )}
                                    </FormField>
                                    {(mailingEnabled ||
                                        external.length > 0) && (
                                        <FormField
                                            control={form.control}
                                            description={
                                                mailingEnabled
                                                    ? __(
                                                          'People without an account. They answer from links in an email, which shows the title, time and place of the event, and your name.',
                                                      )
                                                    : undefined
                                            }
                                            label={__('Invite by email')}
                                            name="externalDraft"
                                        >
                                            {({ field, id, invalid }) => (
                                                <ExternalAttendeesField
                                                    attendees={
                                                        event?.external_attendees ??
                                                        NOBODY
                                                    }
                                                    canInvite={mailingEnabled}
                                                    draft={field.value}
                                                    emails={external}
                                                    id={id}
                                                    invalid={invalid}
                                                    joiners={
                                                        call &&
                                                        !allDay &&
                                                        guestSettings.access !==
                                                            'unknown'
                                                            ? {
                                                                  allowed:
                                                                      guestSettings.access ===
                                                                      'on',
                                                                  chosen: !!joiners,
                                                                  emails: callJoiners(
                                                                      external,
                                                                      joiners,
                                                                  ),
                                                                  onChange:
                                                                      setJoins,
                                                              }
                                                            : undefined
                                                    }
                                                    onAdd={() =>
                                                        void addExternal()
                                                    }
                                                    onDraftChange={(text) => {
                                                        form.clearErrors(
                                                            'externalDraft',
                                                        );
                                                        field.onChange(text);
                                                    }}
                                                    onInviteMember={(
                                                        email,
                                                        { user_id },
                                                    ) => {
                                                        removeExternal(email);
                                                        inviteMember(user_id);
                                                    }}
                                                    onRemove={removeExternal}
                                                />
                                            )}
                                        </FormField>
                                    )}
                                </>
                            ) : (
                                hasAttendees && (
                                    <section
                                        className={cn(
                                            'flex',
                                            'flex-col',
                                            'gap-2',
                                        )}
                                    >
                                        <h3
                                            className={cn(
                                                'font-medium',
                                                'text-sm',
                                            )}
                                        >
                                            {__('Attendees')}
                                        </h3>
                                        <AttendeeList
                                            event={event}
                                            occurrence={
                                                occurrence?.recurrence_id
                                            }
                                            users={(event?.attendees ?? []).map(
                                                (a) => a.user,
                                            )}
                                        />
                                        <ExternalAttendeeList
                                            attendees={
                                                event?.external_attendees ?? []
                                            }
                                        />
                                    </section>
                                )
                            )}
                            <div
                                className={cn(
                                    'gap-3',
                                    'grid',
                                    'sm:grid-cols-2',
                                )}
                            >
                                <FormSwitch
                                    control={form.control}
                                    label={__('Show as busy')}
                                    name="busy"
                                />
                                <FormSwitch
                                    control={form.control}
                                    // As the server shows it to whoever
                                    // doesn't manage the calendar and isn't
                                    // invited.
                                    description={
                                        busy
                                            ? __(
                                                  'Others see only a busy slot, without its details.',
                                              )
                                            : __(
                                                  'Others don’t see it at all: it isn’t busy.',
                                              )
                                    }
                                    label={__('Private')}
                                    name="private"
                                />
                            </div>
                            <FormSelect
                                control={form.control}
                                label={__('Status')}
                                name="status"
                                options={[
                                    {
                                        label: __('Confirmed'),
                                        value: 'confirmed',
                                    },
                                    {
                                        label: __('Tentative'),
                                        value: 'tentative',
                                    },
                                    {
                                        label: __('Cancelled'),
                                        value: 'cancelled',
                                    },
                                ]}
                            />
                            {outsideWorkHours && (
                                <Alert
                                    data-slot="event-outside-work-hours"
                                    variant="warning"
                                >
                                    <AlertDescription>
                                        {__p(
                                            'work-hours',
                                            'This event is outside your workspace’s working hours and will be refused. Keep it inside one working range of its day, or make it an all-day event.',
                                        )}
                                    </AlertDescription>
                                </Alert>
                            )}
                            {rootError && (
                                <div ref={rootErrorRef}>
                                    <FormRootError />
                                </div>
                            )}
                            <DialogFooter
                                className={cn('gap-2', 'sm:justify-between')}
                            >
                                {target?.kind === 'open' ? (
                                    <Button
                                        confirmOnClick={
                                            series
                                                ? undefined
                                                : {
                                                      message: __(
                                                          'The event is deleted for everyone.',
                                                      ),
                                                      title: __(
                                                          'Delete this event?',
                                                      ),
                                                  }
                                        }
                                        type="button"
                                        variant="destructive"
                                        onClick={() =>
                                            series
                                                ? setAsking({ deleting: true })
                                                : void remove()
                                        }
                                    >
                                        {__('Delete')}
                                    </Button>
                                ) : (
                                    <span />
                                )}
                                <div
                                    className={cn(
                                        'flex',
                                        'gap-2',
                                        'justify-end',
                                    )}
                                >
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => onOpenChange(false)}
                                    >
                                        {__('Cancel')}
                                    </Button>
                                    <FormSubmit>{__('Save')}</FormSubmit>
                                </div>
                            </DialogFooter>
                        </Form>
                    )}
                </DialogContent>
            </Dialog>
            <RepeatDialog
                open={repeatOpen}
                start={start}
                value={recurrence}
                onApply={(rrule) =>
                    form.setValue('recurrence', rrule, { shouldDirty: true })
                }
                onOpenChange={setRepeatOpen}
            />
            <AlertDialog
                open={!!confirming}
                onOpenChange={(o) => !o && setConfirming(null)}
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
                                const values = confirming;
                                setConfirming(null);
                                if (values) void save(values);
                            }}
                        >
                            {__('Save')}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            <ScopeDialog
                callChanged={
                    !!asking?.values &&
                    !!initial.current &&
                    hasCall(initial.current) !== hasCall(asking.values)
                }
                deleting={!!asking?.deleting}
                open={!!asking}
                resets={
                    !!asking?.values &&
                    !!initial.current &&
                    changesTimesOrRule(initial.current, asking.values)
                }
                onChoose={onScope}
                onOpenChange={(o) => !o && setAsking(null)}
            />
        </>
    );
}
