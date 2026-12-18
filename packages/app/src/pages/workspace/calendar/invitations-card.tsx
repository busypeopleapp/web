import * as React from 'react';
import { Link } from 'react-router';

import { eventPath } from '@busypeople/app/pages/workspace/calendar/paths';
import { describeError } from '@busypeople/lib/error/describe';
import type {
    CalendarsCalendarOutput as Calendar,
    CalendarsOccurrenceOutput as Occurrence,
} from '@busypeople/server/client/api';
import { Button } from '@busypeople/ui/components/button';
import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@busypeople/ui/components/tooltip';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import {
    useMemberName,
    useMembers,
} from '@busypeople/ui/hooks/members/use-member';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { Check, CircleHelp, X } from 'lucide-react';
import { DateTime } from 'luxon';

/** An invitation waiting for an answer, as listed in a calendar. */
export interface IPendingInvitation {
    /** The calendar listing it: the user's default one. */
    calendar: Calendar;
    occurrence: Occurrence;
    title: string;
}

/**
 * The invitations waiting for the user's answer, each once (a series by
 * its next occurrence), with quick answers for the whole event; opening
 * one shows it in its week, to answer with a comment or for one event.
 */
export function InvitationsCard(props: IInvitationsProps) {
    const { __ } = useI18N();
    return (
        <Card>
            <CardHeader>
                <CardTitle>{__('Invitations')}</CardTitle>
            </CardHeader>
            <CardContent>
                <InvitationsList {...props} />
            </CardContent>
        </Card>
    );
}

interface IInvitationsProps {
    /** Narrow (a side column): the answers as icons, named on hover. */
    compact?: boolean;
    invitations: IPendingInvitation[];
    /** An answer went: the events read again. */
    onAnswered: () => void;
}

/** The invitations waiting for an answer, with quick answers, unboxed. */
export function InvitationsList({
    compact,
    invitations,
    onAnswered,
}: IInvitationsProps) {
    const { __, locale } = useI18N();
    const memberName = useMemberName();
    const lang = locale.luxonCode;
    const { calendars: api, workspaces: workspacesAPI } = useAPI();
    const { workspace } = useWorkspace();
    // A read-only workspace: listed, not answered.
    const { readOnly } = useWorkspaceState();
    const { getLogger } = useLogger();
    const [sending, setSending] = React.useState<null | string>(null);
    const [failed, setFailed] = React.useState(false);
    // Who invited: each organizer's name, read once.
    const organizers = [
        ...new Set(
            invitations
                .map((i) => i.occurrence.details?.created_by)
                .filter((id): id is string => !!id),
        ),
    ];
    const people = useMembers(workspacesAPI, workspace?.id ?? '', organizers);
    const from = (o: Occurrence) => {
        const id = o.details?.created_by;
        if (!id) return null;
        return memberName(people[id]);
    };

    const answer = async (
        event: string,
        value: 'accepted' | 'declined' | 'tentative',
    ) => {
        if (!workspace) return;
        setSending(event);
        setFailed(false);
        try {
            await api.calendarsEventsIdAnswerPut(workspace.id, event, {
                answer: value,
            });
            onAnswered();
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/workspace/calendar:invitations',
            ).debug('a quick answer failed', describeError(err));
            setFailed(true);
        } finally {
            setSending(null);
        }
    };

    return (
        <div
            className={cn('flex', 'flex-col', 'gap-2')}
            data-slot="invitations"
        >
            {failed && (
                <p className={cn('text-destructive', 'text-sm')}>
                    {__('The answer could not be sent.')}
                </p>
            )}
            <ul className={cn('flex', 'flex-col', 'gap-2')}>
                {invitations.map(({ calendar, occurrence: o, title }) => {
                    const event = o.series ?? o.event;
                    const start = DateTime.fromISO(o.start, {
                        zone: o.all_day ? 'utc' : undefined,
                    }).setLocale(lang);
                    return (
                        <li
                            className={cn(
                                'flex',
                                'gap-2',

                                compact ? 'items-start' : 'items-center',
                                !compact && 'flex-wrap',
                            )}
                            key={event}
                        >
                            <Link
                                className={cn(
                                    'flex',
                                    'flex-1',
                                    'flex-col',
                                    'hover:underline',
                                    'text-sm',

                                    compact ? 'min-w-0' : 'min-w-48',
                                )}
                                to={eventPath(calendar.id, o.event, start)}
                            >
                                <span className={cn('font-medium', 'truncate')}>
                                    {title}
                                </span>
                                <span
                                    className={cn(
                                        'text-muted-foreground',
                                        'text-xs',
                                    )}
                                >
                                    {o.all_day
                                        ? start.toLocaleString(
                                              DateTime.DATE_MED_WITH_WEEKDAY,
                                          )
                                        : start.toLocaleString(
                                              DateTime.DATETIME_MED_WITH_WEEKDAY,
                                          )}
                                </span>
                                {from(o) && (
                                    <span
                                        className={cn(
                                            'text-muted-foreground',
                                            'text-xs',
                                            'truncate',
                                        )}
                                    >
                                        {__('From %s', from(o)!)}
                                    </span>
                                )}
                            </Link>
                            {!readOnly && (
                                <div className={cn('flex', 'gap-1')}>
                                    {(
                                        [
                                            ['accepted', __('Accept'), Check],
                                            [
                                                'tentative',
                                                __('Maybe'),
                                                CircleHelp,
                                            ],
                                            ['declined', __('Decline'), X],
                                        ] as const
                                    ).map(([value, label, Icon]) => {
                                        const button = (
                                            <Button
                                                aria-label={
                                                    compact ? label : undefined
                                                }
                                                disabled={sending === event}
                                                key={value}
                                                size={
                                                    compact ? 'icon-sm' : 'sm'
                                                }
                                                type="button"
                                                variant={
                                                    value === 'accepted'
                                                        ? 'default'
                                                        : 'outline'
                                                }
                                                onClick={() =>
                                                    void answer(event, value)
                                                }
                                            >
                                                {compact ? <Icon /> : label}
                                            </Button>
                                        );
                                        // Narrow: icons, named on hover.
                                        return compact ? (
                                            <Tooltip key={value}>
                                                <TooltipTrigger asChild>
                                                    {button}
                                                </TooltipTrigger>
                                                <TooltipContent>
                                                    {label}
                                                </TooltipContent>
                                            </Tooltip>
                                        ) : (
                                            button
                                        );
                                    })}
                                </div>
                            )}
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}
