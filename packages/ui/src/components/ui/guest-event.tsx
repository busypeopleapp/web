import * as React from 'react';
import { useForm } from 'react-hook-form';

import { eventLink } from '@busypeople/lib/calendars/event-info';
import type { GuestAnswer, GuestFailure } from '@busypeople/lib/guests/client';
import type { GuestEventOutput } from '@busypeople/server/client/api';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import {
    Form,
    FormField,
    FormRootError,
    FormSubmit,
    FormTextarea,
} from '@busypeople/ui/components/form';
import { Label } from '@busypeople/ui/components/label';
import {
    RadioGroup,
    RadioGroupItem,
} from '@busypeople/ui/components/radio-group';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import {
    guestAnswerSchema,
    type IGuestAnswerValues,
} from '@busypeople/ui/lib/guest-answer-schema';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import {
    CalendarDays,
    Check,
    MapPin,
    Repeat,
    TriangleAlert,
    UserRound,
} from 'lucide-react';
import { DateTime } from 'luxon';

interface IGuestEventProps {
    event: GuestEventOutput;
    /**
     * The answer picked in the mail: chosen in the form, and recorded only
     * once confirmed (mail scanners open links too).
     */
    linkAnswer: GuestAnswer | null;
    /**
     * Records an answer. Null once done (with the event's new answer), else
     * why not; `changed` and `closed`: `event` is the event as it is now.
     */
    onAnswer: (values: IGuestAnswerValues) => Promise<GuestFailure | null>;
    /** How the event repeats, in words. */
    repeats?: string;
    /** The visitor's time zone. */
    zone: string;
}

/**
 * When an event is, in the visitor's language and zone; null once deleted:
 * its times are then unknown.
 */
function whenOf(
    event: GuestEventOutput,
    zone: string,
    lang: string,
): null | string {
    if (!event.start || !event.end) return null;
    const at = (value: string) =>
        DateTime.fromISO(value, {
            zone: event.all_day ? 'utc' : zone,
        }).setLocale(lang);
    const start = at(event.start);
    // An all-day event ends at the start of the next day.
    const end = event.all_day
        ? at(event.end).minus({ days: 1 })
        : at(event.end);
    const day = (d: DateTime) => d.toLocaleString(DateTime.DATE_HUGE);
    const time = (d: DateTime) => d.toLocaleString(DateTime.TIME_SIMPLE);
    const sameDay = end <= start || start.hasSame(end, 'day');
    if (event.all_day) {
        return sameDay ? day(start) : `${day(start)} – ${day(end)}`;
    }
    return sameDay
        ? `${day(start)}, ${time(start)} – ${time(end)}`
        : `${day(start)}, ${time(start)} – ${day(end)}, ${time(end)}`;
}

/**
 * An event for someone invited to it by email: what it is, and their
 * answer, given or changed here without an account.
 */
export function GuestEvent({
    event,
    linkAnswer,
    onAnswer,
    repeats,
    zone,
}: IGuestEventProps) {
    const { __, __p, locale } = useI18N();
    // Cleared by the server when the event's time changes.
    const given =
        event.answer === 'needs_action'
            ? null
            : { answer: event.answer, comment: event.comment ?? '' };
    const open = event.state === 'active' || event.state === 'changed';
    // Nothing to ask when the link's answer is the one already given.
    const [answering, setAnswering] = React.useState(
        () =>
            !given ||
            event.state === 'changed' ||
            (!!linkAnswer && linkAnswer !== given.answer),
    );
    // The event changed while answering: said until the next answer.
    const [conflict, setConflict] = React.useState(false);
    const form = useForm<IGuestAnswerValues>({
        defaultValues: {
            answer: linkAnswer ?? given?.answer,
            comment: given?.comment ?? '',
        },
        resolver: zodResolver(guestAnswerSchema),
    });

    const submit = async (values: IGuestAnswerValues) => {
        const failure = await onAnswer(values);
        setConflict(failure === 'changed');
        switch (failure) {
            case null:
                setAnswering(false);
                return;
            case 'changed':
                setAnswering(true);
                return;
            case 'too_many':
                form.setError('root', {
                    message: __(
                        'Too many attempts. Wait a moment, then try again.',
                    ),
                });
                return;
            default:
                form.setError('root', {
                    message: __(
                        'Your answer could not be sent. Please try again.',
                    ),
                });
        }
    };

    const choices: [GuestAnswer, string][] = [
        ['accepted', __p('guest-answer', 'Yes')],
        ['tentative', __p('guest-answer', 'Maybe')],
        ['declined', __p('guest-answer', 'No')],
    ];
    const labelOf = (answer: GuestAnswer) =>
        choices.find(([value]) => value === answer)?.[1] ?? '';

    const when = whenOf(event, zone, locale.luxonCode);
    const location = event.location?.trim();
    const link = eventLink(location ?? '', null);
    const row = cn('flex', 'gap-2', 'items-start', 'text-sm');
    const icon = cn('mt-0.5', 'shrink-0', 'size-4', 'text-muted-foreground');
    const warning = conflict
        ? __(
              'This event changed while you were answering. Check it, then confirm your answer again.',
          )
        : event.state === 'changed'
          ? __(
                'This event changed since your answer. Check it, then answer again.',
            )
          : null;
    const closed =
        event.state === 'cancelled'
            ? __('This event was cancelled.')
            : event.state === 'passed'
              ? __('This event is over.')
              : event.state === 'read_only'
                ? __('Answers can’t be sent for now.')
                : null;

    return (
        <Card data-slot="guest-event" data-state={event.state}>
            <CardHeader>
                <CardTitle
                    className={cn(
                        'wrap-anywhere',

                        event.state === 'cancelled' && 'line-through',
                    )}
                >
                    <h1>{event.title || __('Untitled event')}</h1>
                </CardTitle>
                <CardDescription>
                    {__('Invitation from %s', event.workspace)}
                </CardDescription>
            </CardHeader>
            <CardContent className={cn('flex', 'flex-col', 'gap-6')}>
                {closed && (
                    <Alert>
                        <AlertDescription>{closed}</AlertDescription>
                    </Alert>
                )}
                <div className={cn('flex', 'flex-col', 'gap-2')}>
                    {when && (
                        <div className={row}>
                            <CalendarDays aria-hidden className={icon} />
                            <div>
                                <p>{when}</p>
                                {!event.all_day && (
                                    <p
                                        className={cn(
                                            'text-muted-foreground',
                                            'text-xs',
                                        )}
                                    >
                                        {__('In your time zone: %s', zone)}
                                    </p>
                                )}
                            </div>
                        </div>
                    )}
                    {repeats && (
                        <p className={row}>
                            <Repeat aria-hidden className={icon} />
                            {repeats}
                        </p>
                    )}
                    {location && (
                        <p className={cn(row, 'wrap-anywhere')}>
                            <MapPin aria-hidden className={icon} />
                            {link && link === location ? (
                                <a
                                    className={cn(
                                        'underline',
                                        'underline-offset-4',
                                    )}
                                    href={link}
                                    rel="noopener noreferrer"
                                    target="_blank"
                                >
                                    {link}
                                </a>
                            ) : (
                                location
                            )}
                        </p>
                    )}
                    {event.organizer && (
                        <p className={row}>
                            <UserRound aria-hidden className={icon} />
                            {__('Organized by %s', event.organizer)}
                        </p>
                    )}
                </div>
                {open && warning && (
                    <Alert variant="warning">
                        <TriangleAlert />
                        <AlertDescription>{warning}</AlertDescription>
                    </Alert>
                )}
                {given && !(open && answering) && (
                    <Alert variant={open ? 'success' : 'default'}>
                        <Check />
                        <AlertTitle>
                            {__('Your answer: %s', labelOf(given.answer))}
                        </AlertTitle>
                        {given.comment && (
                            <AlertDescription
                                className={cn(
                                    'wrap-anywhere',
                                    'whitespace-pre-wrap',
                                )}
                            >
                                {given.comment}
                            </AlertDescription>
                        )}
                    </Alert>
                )}
                {open && !answering && (
                    <Button
                        className={cn('self-start')}
                        type="button"
                        variant="outline"
                        onClick={() => {
                            form.reset({
                                answer: given?.answer,
                                comment: given?.comment ?? '',
                            });
                            setAnswering(true);
                        }}
                    >
                        {__('Change my answer')}
                    </Button>
                )}
                {open && answering && (
                    <Form
                        className={cn('flex', 'flex-col', 'gap-4')}
                        form={form}
                        onSubmit={submit}
                    >
                        <FormRootError />
                        {given && (
                            <p
                                className={cn(
                                    'text-muted-foreground',
                                    'text-sm',
                                )}
                            >
                                {__(
                                    'Your answer so far: %s',
                                    labelOf(given.answer),
                                )}
                            </p>
                        )}
                        <FormField
                            control={form.control}
                            label={__('Will you come?')}
                            name="answer"
                            required
                        >
                            {({ field, id, invalid }) => (
                                <RadioGroup
                                    aria-invalid={invalid}
                                    aria-label={__('Will you come?')}
                                    aria-required
                                    className={cn('flex-row', 'gap-2')}
                                    id={id}
                                    value={field.value ?? ''}
                                    onBlur={field.onBlur}
                                    onValueChange={field.onChange}
                                >
                                    {choices.map(([value, label]) => (
                                        <Label
                                            className={cn(
                                                'border',
                                                'cursor-pointer',
                                                'flex-1',
                                                'gap-2',
                                                'has-data-[state=checked]:bg-primary/5',
                                                'has-data-[state=checked]:border-primary',
                                                'px-3',
                                                'py-2.5',
                                                'rounded-md',
                                            )}
                                            key={value}
                                        >
                                            <RadioGroupItem value={value} />
                                            {label}
                                        </Label>
                                    ))}
                                </RadioGroup>
                            )}
                        </FormField>
                        <FormTextarea
                            control={form.control}
                            label={__('Comment')}
                            name="comment"
                            placeholder={__('Optional')}
                        />
                        <FormSubmit className={cn('self-start')}>
                            {__('Confirm my answer')}
                        </FormSubmit>
                    </Form>
                )}
            </CardContent>
        </Card>
    );
}
