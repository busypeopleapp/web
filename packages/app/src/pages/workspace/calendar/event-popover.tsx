import * as React from 'react';

import { useRecurrenceText } from '@busypeople/app/pages/workspace/calendar/use-recurrence-text';
import { eventCallTarget } from '@busypeople/lib/calendars/event-call';
import {
    answersFor,
    eventLink,
    formatLength,
    guestCounts,
} from '@busypeople/lib/calendars/event-info';
import type {
    CalendarsCalendarOutput as Calendar,
    CalendarsEventOutput as CalendarEvent,
    CalendarsOccurrenceOutput as Occurrence,
} from '@busypeople/server/client/api';
import { Badge } from '@busypeople/ui/components/badge';
import { BotBadge } from '@busypeople/ui/components/bot-badge';
import { Button } from '@busypeople/ui/components/button';
import { EventCall } from '@busypeople/ui/components/event-call';
import {
    Popover,
    PopoverAnchor,
    PopoverContent,
} from '@busypeople/ui/components/popover';
import { ViaAppBadges } from '@busypeople/ui/components/via-app-badge';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useTimeZone from '@busypeople/ui/hooks/auth/use-time-zone';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import {
    useMemberName,
    useMembers,
} from '@busypeople/ui/hooks/members/use-member';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import {
    Check,
    CircleHelp,
    Clock,
    Crown,
    Link as LinkIcon,
    MapPin,
    Pencil,
    Repeat,
    Trash2,
    UserRound,
    X,
} from 'lucide-react';
import { DateTime } from 'luxon';

/** What a popover shows: an occurrence, from the calendar listing it. */
export interface IEventPeek {
    /** The item clicked, to point at. */
    anchor: HTMLElement;
    calendar: Calendar;
    /** The calendar's name, as shown (an unnamed default: its owner's). */
    calendarName: string;
    /** The user may change it (and delete it). */
    canEdit: boolean;
    occurrence: Occurrence;
    title: string;
}

/**
 * An event at a glance, next to it in the calendar: when, where, its link,
 * what it's about, who organizes and who comes; then Edit (or Open, to
 * answer) and Delete.
 */
export function EventPopover({
    onDelete,
    onEdit,
    onOpenChange,
    peek,
}: {
    onDelete: (peek: IEventPeek) => void;
    /** Opens it in its dialog: to change it, or to answer. */
    onEdit: (peek: IEventPeek) => void;
    onOpenChange: (open: boolean) => void;
    peek: IEventPeek | null;
}) {
    return (
        <Popover open={!!peek} onOpenChange={onOpenChange}>
            {peek && (
                <>
                    <PopoverAnchor virtualRef={{ current: peek.anchor }} />
                    <PopoverContent
                        align="start"
                        className={cn('flex', 'flex-col', 'gap-3', 'w-80')}
                        collisionPadding={16}
                        data-slot="event-popover"
                        side="right"
                    >
                        <Peek
                            peek={peek}
                            onClose={() => onOpenChange(false)}
                            onDelete={() => onDelete(peek)}
                            onEdit={() => onEdit(peek)}
                        />
                    </PopoverContent>
                </>
            )}
        </Popover>
    );
}

function Peek({
    onClose,
    onDelete,
    onEdit,
    peek,
}: {
    onClose: () => void;
    onDelete: () => void;
    onEdit: () => void;
    peek: IEventPeek;
}) {
    const { __, __n, __p, locale } = useI18N();
    const memberName = useMemberName();
    const lang = locale.luxonCode;
    const zone = useTimeZone();
    const { workspaces: workspacesAPI } = useAPI();
    const { workspace } = useWorkspace();
    const { readOnly } = useWorkspaceState();
    const recurrenceText = useRecurrenceText();
    const { calendar, occurrence: o } = peek;
    const details = o.details;
    // The event read whole: the list of events may leave its guests out.
    const { calendars: calendarsAPI } = useAPI();
    const workspaceId = workspace?.id;
    const [event, setEvent] = React.useState<CalendarEvent | null>(null);
    React.useEffect(() => {
        if (!workspaceId || !details || details.masked) return;
        let cancelled = false;
        calendarsAPI
            .calendarsEventsIdGet(workspaceId, o.event)
            .then((res) => {
                if (!cancelled) setEvent(res.data);
            })
            .catch(() => undefined);
        return () => {
            cancelled = true;
        };
    }, [calendarsAPI, details, o.event, workspaceId]);
    // Each guest's answer to this occurrence (or to the series).
    const attendees = answersFor(
        event?.attendees ?? details?.attendees,
        event?.occurrence_answers ?? details?.occurrence_answers,
        o.recurrence_id ?? o.start,
    );
    // Those invited by email: one answer for all of a series.
    const external =
        (event ? event.external_attendees : details?.external_attendees) ?? [];
    const organizer = event?.created_by ?? details?.created_by ?? null;
    const people = useMembers(workspacesAPI, workspace?.id ?? '', [
        ...(organizer ? [organizer] : []),
        ...attendees.map((a) => a.user),
    ]);
    // A bot is shown, not counted: it answers nothing.
    const isBot = (id: string) => people[id]?.kind === 'bot';
    const bots = attendees.filter((a) => isBot(a.user));
    const persons = attendees.filter((a) => !isBot(a.user));
    const everyone = [...persons, ...external];
    const counts = guestCounts(everyone);
    const declined = everyone.filter((a) => a.answer === 'declined').length;
    const waiting = everyone.length - counts.yes - counts.maybe - declined;

    // Its call: for who created it and the members invited.
    const { user } = useAuth();
    const callTarget = React.useMemo(() => eventCallTarget(o), [o]);
    const hasCall =
        !!(event ?? details)?.call_enabled &&
        !!user &&
        (organizer === user.id || attendees.some((a) => a.user === user.id));

    const nameOf = (id: string) => memberName(people[id]);

    const start = DateTime.fromISO(o.start, {
        zone: o.all_day ? 'utc' : zone,
    }).setLocale(lang);
    const end = DateTime.fromISO(o.end, {
        zone: o.all_day ? 'utc' : zone,
    }).setLocale(lang);
    const when = o.all_day
        ? end.diff(start, 'days').days > 1
            ? `${start.toLocaleString(DateTime.DATE_MED_WITH_WEEKDAY)} – ${end.minus({ days: 1 }).toLocaleString(DateTime.DATE_MED_WITH_WEEKDAY)}`
            : start.toLocaleString(DateTime.DATE_MED_WITH_WEEKDAY)
        : `${start.toLocaleString(DateTime.DATE_MED_WITH_WEEKDAY)}, ${start.toLocaleString(DateTime.TIME_SIMPLE)} – ${end.toLocaleString(DateTime.TIME_SIMPLE)} (${formatLength(end.diff(start, 'minutes').minutes)})`;
    const link = eventLink(details?.location, details?.description);
    const color = calendar.pref_color || calendar.color || undefined;
    const row = cn('flex', 'gap-2', 'items-start', 'text-sm');
    const icon = cn('mt-0.5', 'shrink-0', 'size-4', 'text-muted-foreground');
    const answerLabel = (answer: string) =>
        answer === 'accepted'
            ? __('Accepted')
            : answer === 'tentative'
              ? __('Maybe')
              : answer === 'declined'
                ? __p('calendar-answer', 'Declined')
                : __('No answer yet');

    return (
        <>
            <div className={cn('flex', 'gap-2', 'items-start')}>
                <span
                    aria-hidden
                    className={cn(
                        'bg-primary',
                        'mt-1.5',
                        'rounded-full',
                        'shrink-0',
                        'size-3',
                    )}
                    style={color ? { background: color } : undefined}
                />
                <div className={cn('flex', 'flex-1', 'flex-col', 'min-w-0')}>
                    <h3 className={cn('wrap-break-word', 'font-semibold')}>
                        {peek.title}
                    </h3>
                    <span className={cn('text-muted-foreground', 'text-xs')}>
                        {peek.calendarName}
                    </span>
                </div>
                <Button
                    aria-label={__('Close')}
                    className={cn('-mr-2', '-mt-1', 'shrink-0')}
                    size="icon-sm"
                    type="button"
                    variant="ghost"
                    onClick={onClose}
                >
                    <X />
                </Button>
            </div>
            <p className={row}>
                <Clock className={icon} />
                <span>{when}</span>
            </p>
            {details?.recurrence && (
                <p className={row}>
                    <Repeat className={icon} />
                    <span>{recurrenceText(details.recurrence, start)}</span>
                </p>
            )}
            {details?.location && details.location !== link && (
                <p className={row}>
                    <MapPin className={icon} />
                    <span className={cn('wrap-break-word', 'min-w-0')}>
                        {details.location}
                    </span>
                </p>
            )}
            {link && (
                <p className={row}>
                    <LinkIcon className={icon} />
                    <a
                        className={cn(
                            'break-all',
                            'hover:underline',
                            'min-w-0',
                            'text-primary',
                        )}
                        href={link}
                        rel="noreferrer"
                        target="_blank"
                    >
                        {link}
                    </a>
                </p>
            )}
            {hasCall && (
                <EventCall
                    organizer={organizer === user.id}
                    target={callTarget}
                    title={peek.title}
                    onJoin={onClose}
                />
            )}
            {details?.description && (
                <p
                    className={cn(
                        'line-clamp-4',
                        'text-muted-foreground',
                        'text-sm',
                        'whitespace-pre-line',
                    )}
                >
                    {details.description}
                </p>
            )}
            {everyone.length + bots.length > 0 && (
                <section
                    aria-label={__('Attendees')}
                    className={cn('flex', 'flex-col', 'gap-1.5', 'text-sm')}
                    data-slot="event-popover-guests"
                >
                    <p className={row}>
                        <UserRound className={icon} />
                        <span>
                            <span className={cn('font-medium')}>
                                {__n(
                                    '%d attendee',
                                    '%d attendees',
                                    everyone.length,
                                    everyone.length,
                                )}
                            </span>
                            <span className={cn('text-muted-foreground')}>
                                {' · '}
                                {[
                                    counts.yes &&
                                        __n(
                                            '%d yes',
                                            '%d yes',
                                            counts.yes,
                                            counts.yes,
                                        ),
                                    counts.maybe &&
                                        __n(
                                            '%d maybe',
                                            '%d maybe',
                                            counts.maybe,
                                            counts.maybe,
                                        ),
                                    declined &&
                                        __n(
                                            '%d no',
                                            '%d no',
                                            declined,
                                            declined,
                                        ),
                                    waiting &&
                                        __n(
                                            '%d awaiting',
                                            '%d awaiting',
                                            waiting,
                                            waiting,
                                        ),
                                ]
                                    .filter(Boolean)
                                    .join(', ')}
                            </span>
                        </span>
                    </p>
                    <ul
                        className={cn(
                            'flex',
                            'flex-col',
                            'gap-1',
                            'max-h-48',
                            'overflow-y-auto',
                            'pl-6',
                        )}
                    >
                        {organizer && (
                            <li
                                className={cn(
                                    'flex',
                                    'gap-1.5',
                                    'items-center',
                                )}
                            >
                                <Crown
                                    className={cn(
                                        'size-3.5',
                                        'text-muted-foreground',
                                    )}
                                />
                                <span className={cn('truncate')}>
                                    {nameOf(organizer)}
                                </span>
                                <ViaAppBadges
                                    created={
                                        event?.created_via_app ??
                                        details?.created_via_app
                                    }
                                    updated={
                                        event?.updated_via_app ??
                                        details?.updated_via_app
                                    }
                                />
                                <span
                                    className={cn(
                                        'ml-auto',
                                        'shrink-0',
                                        'text-muted-foreground',
                                        'text-xs',
                                    )}
                                >
                                    {__('Organizer')}
                                </span>
                            </li>
                        )}
                        {persons.map((a) => (
                            <Attendee
                                answer={a.answer}
                                answerLabel={answerLabel(a.answer)}
                                comment={a.comment}
                                key={a.user}
                                name={nameOf(a.user)}
                            />
                        ))}
                        {external.map((a) => (
                            <Attendee
                                answer={a.answer}
                                answerLabel={answerLabel(a.answer)}
                                comment={a.comment}
                                external
                                key={a.id}
                                name={a.email}
                            />
                        ))}
                        {bots.map((a) => (
                            <li key={a.user}>
                                {nameOf(a.user)} <BotBadge />
                            </li>
                        ))}
                    </ul>
                </section>
            )}
            {o.invitation && o.answer && (
                <p className={cn('text-muted-foreground', 'text-sm')}>
                    {__('Your answer: %s', answerLabel(o.answer))}
                </p>
            )}
            <div className={cn('flex', 'gap-2', 'justify-end')}>
                {peek.canEdit && (
                    <Button
                        size="sm"
                        type="button"
                        variant="ghost"
                        onClick={onDelete}
                    >
                        <Trash2 />
                        {__('Delete')}
                    </Button>
                )}
                <Button size="sm" type="button" onClick={onEdit}>
                    {peek.canEdit && <Pencil />}
                    {peek.canEdit
                        ? __('Edit')
                        : o.invitation && !readOnly
                          ? __('Answer')
                          : __('Open')}
                </Button>
            </div>
        </>
    );
}

/** Someone invited: their answer, and their comment. */
function Attendee({
    answer,
    answerLabel,
    comment,
    external = false,
    name,
}: {
    answer: string;
    answerLabel: string;
    comment?: string;
    /** Invited by email, from outside the workspace. */
    external?: boolean;
    name: string;
}) {
    const { __p } = useI18N();
    return (
        <li className={cn('flex', 'flex-col')}>
            <span className={cn('flex', 'gap-1.5', 'items-center')}>
                {answer === 'accepted' ? (
                    <Check
                        className={cn('shrink-0', 'size-3.5', 'text-green-600')}
                    />
                ) : answer === 'tentative' ? (
                    <CircleHelp
                        className={cn('shrink-0', 'size-3.5', 'text-amber-600')}
                    />
                ) : answer === 'declined' ? (
                    <X
                        className={cn(
                            'shrink-0',
                            'size-3.5',
                            'text-destructive',
                        )}
                    />
                ) : (
                    <Clock
                        className={cn(
                            'shrink-0',
                            'size-3.5',
                            'text-muted-foreground',
                        )}
                    />
                )}
                <span className={cn('truncate')} title={name}>
                    {name}
                </span>
                {external && (
                    <Badge className={cn('shrink-0')} variant="secondary">
                        {__p('attendee', 'External')}
                    </Badge>
                )}
                <span
                    className={cn(
                        'ml-auto',
                        'shrink-0',
                        'text-muted-foreground',
                        'text-xs',
                    )}
                >
                    {answerLabel}
                </span>
            </span>
            {comment && (
                <span
                    className={cn(
                        'italic',
                        'pl-5',
                        'text-muted-foreground',
                        'text-xs',
                        'wrap-anywhere',
                    )}
                >
                    “{comment}”
                </span>
            )}
        </li>
    );
}
