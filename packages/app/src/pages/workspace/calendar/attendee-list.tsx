import {
    type Answer,
    answerOf,
} from '@busypeople/app/pages/workspace/calendar/schema';
import type { CalendarsEventOutput as CalendarEvent } from '@busypeople/server/client/api';
import { Badge } from '@busypeople/ui/components/badge';
import { BotBadge } from '@busypeople/ui/components/bot-badge';
import { Button } from '@busypeople/ui/components/button';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import {
    useMemberName,
    useMembers,
} from '@busypeople/ui/hooks/members/use-member';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { X } from 'lucide-react';

/**
 * The members invited to an event, each with their answer and comment (to the
 * occurrence shown when they answered it alone); removable from the list
 * with `onRemove` (the organizer, editing).
 */
export function AttendeeList({
    event,
    occurrence,
    onRemove,
    users,
}: {
    /** The event read, for the answers; none for a new one. */
    event: CalendarEvent | null;
    /** The original start of the occurrence shown. */
    occurrence?: null | string;
    onRemove?: (user: string) => void;
    users: string[];
}) {
    const { __, __p } = useI18N();
    const memberName = useMemberName();
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const members = useMembers(api, workspace?.id, users);
    if (!users.length) return null;

    const labels: Record<Answer, string> = {
        accepted: __('Accepted'),
        declined: __p('calendar-answer', 'Declined'),
        needs_action: __('No answer yet'),
        tentative: __('Maybe'),
    };

    return (
        <ul className={cn('flex', 'flex-col', 'gap-1')}>
            {users.map((user) => {
                const member = members[user];
                const bot = member?.kind === 'bot';
                // A bot is there or not: it answers nothing.
                const answer = bot ? null : answerOf(event, user, occurrence);
                return (
                    <li
                        className={cn(
                            'flex',
                            'gap-2',
                            'items-start',
                            'text-sm',
                        )}
                        key={user}
                    >
                        <div
                            className={cn(
                                'flex',
                                'flex-1',
                                'flex-col',
                                'min-w-0',
                            )}
                        >
                            <span className={cn('truncate')}>
                                {memberName(member)}
                                {bot && <BotBadge className={cn('ml-1.5')} />}
                            </span>
                            {answer?.comment && (
                                <span
                                    className={cn(
                                        'text-muted-foreground',
                                        'text-xs',
                                        'whitespace-pre-wrap',
                                    )}
                                >
                                    {answer.comment}
                                </span>
                            )}
                        </div>
                        {answer && (
                            <Badge
                                variant={
                                    answer.answer === 'accepted'
                                        ? 'default'
                                        : 'outline'
                                }
                            >
                                {answer.hidden
                                    ? __('Removed it')
                                    : labels[answer.answer]}
                            </Badge>
                        )}
                        {onRemove && (
                            <Button
                                aria-label={__('Remove')}
                                size="icon-sm"
                                title={__('Remove')}
                                type="button"
                                variant="ghost"
                                onClick={() => onRemove(user)}
                            >
                                <X />
                            </Button>
                        )}
                    </li>
                );
            })}
        </ul>
    );
}
