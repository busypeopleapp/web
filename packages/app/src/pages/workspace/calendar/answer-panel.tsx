import * as React from 'react';
import { useForm, useWatch } from 'react-hook-form';

import {
    type Answer,
    answerOf,
    answerSchema,
    answerTarget,
    type IAnswerFormValues,
} from '@busypeople/app/pages/workspace/calendar/schema';
import { describeError } from '@busypeople/lib/error/describe';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import type {
    CalendarsEventOutput as CalendarEvent,
    CalendarsOccurrenceOutput as Occurrence,
} from '@busypeople/server/client/api';
import { Button } from '@busypeople/ui/components/button';
import {
    Form,
    FormRootError,
    FormSelect,
    FormTextarea,
} from '@busypeople/ui/components/form';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';

/**
 * The user's answer to an event they are invited to: accept, maybe or
 * decline, with a comment; for an occurrence of a series, for it alone or
 * for all the events. Also removes the invitation from their calendar
 * (declining it).
 */
export function AnswerPanel({
    event,
    me,
    occurrence,
    onAnswered,
    onRemoved,
}: {
    event: CalendarEvent;
    me: string;
    /** The occurrence opened, when one was. */
    occurrence: null | Occurrence;
    /** Answered: the event with its answers now. */
    onAnswered: (event: CalendarEvent) => void;
    /** Removed from the user's calendar. */
    onRemoved: () => void;
}) {
    const { __, __p } = useI18N();
    const { calendars: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const recurrenceId = occurrence?.recurrence_id ?? null;
    const current = answerOf(event, me, recurrenceId);
    const inSeries = !!occurrence?.series;
    const form = useForm<IAnswerFormValues>({
        defaultValues: { comment: current?.comment ?? '', scope: 'one' },
        resolver: zodResolver(answerSchema),
    });
    const [sending, setSending] = React.useState<Answer | null>(null);
    // The comment changed after answering: saved with the same answer.
    const comment = useWatch({ control: form.control, name: 'comment' });
    const answered =
        current && current.answer !== 'needs_action' ? current.answer : null;
    const commentChanged =
        !!answered && comment.trim() !== (current?.comment ?? '').trim();

    const fail = (err: unknown) => {
        getLogger('@busypeople/app/pages/workspace/calendar:answer').debug(
            'an answer failed',
            describeError(err),
        );
        if (!setServiceErrors(form, err)) {
            form.setError('root', {
                message: __('The answer could not be sent.'),
            });
        }
    };

    const send = (answer: Exclude<Answer, 'needs_action'>) =>
        form.handleSubmit(async (values) => {
            if (!workspace) return;
            const to = occurrence
                ? answerTarget(occurrence, inSeries ? values.scope : 'one')
                : { event: event.id };
            setSending(answer);
            try {
                const res = await api.calendarsEventsIdAnswerPut(
                    workspace.id,
                    to.event,
                    {
                        answer,
                        comment: values.comment,
                        occurrence: to.occurrence,
                    },
                );
                onAnswered(res.data);
            } catch (err) {
                fail(err);
            } finally {
                setSending(null);
            }
        })();

    const remove = async () => {
        if (!workspace) return;
        try {
            await api.calendarsEventsIdAnswerDelete(
                workspace.id,
                occurrence?.series ?? event.id,
            );
            onRemoved();
        } catch (err) {
            fail(err);
        }
    };

    const choices: [Exclude<Answer, 'needs_action'>, string][] = [
        ['accepted', __('Accept')],
        ['tentative', __('Maybe')],
        ['declined', __('Decline')],
    ];

    return (
        <Form
            className={cn(
                'border',
                'flex',
                'flex-col',
                'gap-3',
                'p-3',
                'rounded-lg',
            )}
            data-slot="answer-panel"
            form={form}
            onSubmit={() => undefined}
        >
            <p className={cn('font-medium', 'text-sm')}>
                {current?.answer === 'needs_action' || !current
                    ? __('You are invited. Will you come?')
                    : __('Your answer')}
            </p>
            <FormRootError />
            {inSeries && (
                <FormSelect
                    control={form.control}
                    label={__('Answer for')}
                    name="scope"
                    options={[
                        { label: __('This event'), value: 'one' },
                        { label: __('All events'), value: 'all' },
                    ]}
                />
            )}
            <FormTextarea
                control={form.control}
                label={__('Comment')}
                name="comment"
                placeholder={__('Optional')}
            />
            {commentChanged && answered && (
                <Button
                    className={cn('self-end')}
                    disabled={!!sending}
                    size="sm"
                    type="button"
                    variant="secondary"
                    onClick={() => void send(answered)}
                >
                    {__p('calendar-answer', 'Save comment')}
                </Button>
            )}
            <div className={cn('flex', 'flex-wrap', 'gap-2')}>
                {choices.map(([answer, label]) => (
                    <Button
                        aria-pressed={current?.answer === answer}
                        disabled={!!sending}
                        key={answer}
                        size="sm"
                        type="button"
                        variant={
                            current?.answer === answer ? 'default' : 'outline'
                        }
                        onClick={() => void send(answer)}
                    >
                        {label}
                    </Button>
                ))}
                <Button
                    className={cn('ml-auto')}
                    confirmOnClick={{
                        message: __(
                            'It leaves your calendar, and counts as declining. Answering again brings it back.',
                        ),
                        title: __('Remove from my calendar?'),
                    }}
                    size="sm"
                    type="button"
                    variant="ghost"
                    onClick={() => void remove()}
                >
                    {__('Remove from my calendar')}
                </Button>
            </div>
        </Form>
    );
}
