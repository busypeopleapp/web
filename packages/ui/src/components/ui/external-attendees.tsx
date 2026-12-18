import * as React from 'react';

import { MAX_CALL_GUESTS } from '@busypeople/lib/calendars/event-call';
import { describeError } from '@busypeople/lib/error/describe';
import type {
    CalendarsExternalAttendeeOutput,
    WorkspacesWorkspaceMemberOutput,
} from '@busypeople/server/client/api';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Badge } from '@busypeople/ui/components/badge';
import { Button } from '@busypeople/ui/components/button';
import { Checkbox } from '@busypeople/ui/components/checkbox';
import { Input } from '@busypeople/ui/components/input';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { useMemberDisplayName } from '@busypeople/ui/hooks/members/use-member';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { X } from 'lucide-react';

type Member = WorkspacesWorkspaceMemberOutput;

/** Who of the people invited by email joins the event's call. */
interface IExternalJoiners {
    /** The workspace has guest access: else none of them can join. */
    allowed: boolean;
    /** Someone was chosen, or left out: not the choice by default. */
    chosen: boolean;
    emails: readonly string[];
    onChange: (email: string, joins: boolean) => void;
}

interface IExternalAttendeeListProps {
    /** Their answers, as read; those just added have none. */
    attendees: readonly CalendarsExternalAttendeeOutput[];
    /** The addresses to show, when they aren't only those read. */
    emails?: readonly string[];
    /** Lets choose who joins the event's call. */
    joiners?: IExternalJoiners;
    /** Those found to be members, by address. */
    members?: ReadonlyMap<string, Member>;
    /** Invites as a member someone whose address is one's. */
    onInviteMember?: (email: string, member: Member) => void;
    onRemove?: (email: string) => void;
}

/**
 * The people invited to an event by email, from outside the workspace:
 * each marked so, with their answer and comment. They answer once for a
 * whole series.
 */
function ExternalAttendeeList({
    attendees,
    emails = attendees.map((a) => a.email),
    joiners,
    members,
    onInviteMember,
    onRemove,
}: IExternalAttendeeListProps) {
    const { __, __p } = useI18N();
    const nameOf = useMemberDisplayName();
    if (!emails.length) return null;

    const labels: Record<CalendarsExternalAttendeeOutput['answer'], string> = {
        accepted: __('Accepted'),
        declined: __p('calendar-answer', 'Declined'),
        needs_action: __('No answer yet'),
        tentative: __('Maybe'),
    };

    return (
        <ul
            aria-label={__('External people')}
            className={cn('flex', 'flex-col', 'gap-1')}
            data-slot="external-attendees"
        >
            {emails.map((email) => {
                const attendee = attendees.find((a) => a.email === email);
                const member = members?.get(email);
                const joins = !!joiners?.emails.includes(email);
                return (
                    <li
                        aria-label={email}
                        className={cn(
                            'flex',
                            'gap-2',
                            'items-start',
                            'text-sm',
                        )}
                        key={email}
                    >
                        <div
                            className={cn(
                                'flex',
                                'flex-1',
                                'flex-col',
                                'min-w-0',
                            )}
                        >
                            <span
                                className={cn(
                                    'flex',
                                    'gap-2',
                                    'items-center',
                                    'min-w-0',
                                )}
                            >
                                <span className={cn('truncate')} title={email}>
                                    {email}
                                </span>
                                <Badge
                                    className={cn('shrink-0')}
                                    variant="secondary"
                                >
                                    {__p('attendee', 'External')}
                                </Badge>
                            </span>
                            {attendee?.comment && (
                                <span
                                    className={cn(
                                        'text-muted-foreground',
                                        'text-xs',
                                        'whitespace-pre-wrap',
                                        'wrap-anywhere',
                                    )}
                                >
                                    {attendee.comment}
                                </span>
                            )}
                            {joiners?.allowed && (
                                <label
                                    className={cn(
                                        'flex',
                                        'gap-2',
                                        'items-center',
                                        'py-1',
                                        'text-muted-foreground',
                                        'text-xs',
                                        'w-fit',
                                    )}
                                >
                                    <Checkbox
                                        aria-label={__(
                                            '%s can join the call',
                                            email,
                                        )}
                                        checked={joins}
                                        disabled={
                                            !joins &&
                                            joiners.emails.length >=
                                                MAX_CALL_GUESTS
                                        }
                                        onCheckedChange={(on) =>
                                            joiners.onChange(email, on === true)
                                        }
                                    />
                                    {__('Can join the call')}
                                </label>
                            )}
                            {member && onInviteMember && (
                                <span
                                    className={cn(
                                        'flex',
                                        'flex-wrap',
                                        'gap-x-2',
                                        'items-center',
                                        'text-muted-foreground',
                                        'text-xs',
                                    )}
                                >
                                    {__(
                                        '%s is a member of this workspace.',
                                        nameOf(member),
                                    )}
                                    <Button
                                        className={cn(
                                            'h-auto',
                                            'p-0',
                                            'text-xs',
                                        )}
                                        type="button"
                                        variant="link"
                                        onClick={() =>
                                            onInviteMember(email, member)
                                        }
                                    >
                                        {__('Invite as a member')}
                                    </Button>
                                </span>
                            )}
                        </div>
                        {attendee && (
                            <Badge
                                className={cn('shrink-0')}
                                variant={
                                    attendee.answer === 'accepted'
                                        ? 'default'
                                        : 'outline'
                                }
                            >
                                {labels[attendee.answer]}
                            </Badge>
                        )}
                        {onRemove && (
                            <Button
                                aria-label={__('Remove %s', email)}
                                size="icon-sm"
                                title={__('Remove')}
                                type="button"
                                variant="ghost"
                                onClick={() => onRemove(email)}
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

const LOGGER = '@busypeople/ui/components/external-attendees';

/** The members whose address is one of `emails`, each looked up once. */
function useMembersByEmail(
    emails: readonly string[],
): ReadonlyMap<string, Member> {
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const workspaceId = workspace?.id;
    const asked = React.useRef(new Set<string>());
    const [found, setFound] = React.useState<ReadonlyMap<string, Member>>(
        () => new Map(),
    );
    React.useEffect(() => {
        if (!workspaceId) return;
        for (const email of emails) {
            const key = `${workspaceId} ${email}`;
            if (asked.current.has(key)) continue;
            asked.current.add(key);
            api.workspacesMembersGet(workspaceId, 'items=0-9', email).then(
                ({ data }) => {
                    const member = data.list.find(
                        (m) => m.email.toLowerCase() === email,
                    );
                    if (member) setFound((f) => new Map(f).set(email, member));
                },
                // The server refuses a member's address anyway.
                (err: unknown) =>
                    getLogger(LOGGER).debug(
                        'could not look an address up',
                        describeError(err),
                    ),
            );
        }
    }, [api, emails, getLogger, workspaceId]);
    return found;
}

interface IExternalAttendeesFieldProps {
    /** Those invited already, with their answers. */
    attendees: readonly CalendarsExternalAttendeeOutput[];
    /** More can be invited: the instance sends emails. */
    canInvite: boolean;
    /** What is typed, not in the list yet. */
    draft: string;
    emails: readonly string[];
    id?: string;
    invalid?: boolean;
    /** For an event with a call: who joins it. */
    joiners?: IExternalJoiners;
    /** Puts what is typed in the list. */
    onAdd: () => void;
    onDraftChange: (draft: string) => void;
    onInviteMember: (email: string, member: Member) => void;
    onRemove: (email: string) => void;
}

/**
 * Who is invited to an event by email, for its organizer: addresses added
 * one or several at once, and removed. A member's address is said to be
 * one, with the offer to invite them as a member instead.
 */
function ExternalAttendeesField({
    attendees,
    canInvite,
    draft,
    emails,
    id,
    invalid,
    joiners,
    onAdd,
    onDraftChange,
    onInviteMember,
    onRemove,
}: IExternalAttendeesFieldProps) {
    const { __, __p } = useI18N();
    const added = React.useMemo(
        () => emails.filter((e) => !attendees.some((a) => a.email === e)),
        [attendees, emails],
    );
    const members = useMembersByEmail(added);
    return (
        <div className={cn('flex', 'flex-col', 'gap-2')}>
            {canInvite && (
                <div className={cn('flex', 'gap-2')}>
                    <Input
                        aria-invalid={invalid}
                        autoComplete="off"
                        className={cn('flex-1', 'min-w-0')}
                        id={id}
                        ignorePasswordManagers
                        inputMode="email"
                        placeholder="name@example.com"
                        value={draft}
                        onChange={(e) => onDraftChange(e.target.value)}
                        onKeyDown={(e) => {
                            // Adds it, instead of saving the event.
                            if (e.key !== 'Enter' || !draft.trim()) return;
                            e.preventDefault();
                            onAdd();
                        }}
                    />
                    <Button
                        disabled={!draft.trim()}
                        type="button"
                        variant="outline"
                        onClick={onAdd}
                    >
                        {__p('attendee', 'Add')}
                    </Button>
                </div>
            )}
            {joiners &&
                emails.length > 0 &&
                (joiners.allowed &&
                !joiners.chosen &&
                emails.length > MAX_CALL_GUESTS ? (
                    <Alert variant="warning">
                        <AlertDescription>
                            {__(
                                'Choose who can join the call: %d people at most. Until then, none of them can.',
                                MAX_CALL_GUESTS,
                            )}
                        </AlertDescription>
                    </Alert>
                ) : (
                    <p className={cn('text-muted-foreground', 'text-sm')}>
                        {joiners.allowed
                            ? __(
                                  'Up to %d of them can join the call, from a link in an email.',
                                  MAX_CALL_GUESTS,
                              )
                            : __(
                                  'They can answer, but not join the call: guest access is off in this workspace.',
                              )}
                    </p>
                ))}
            <ExternalAttendeeList
                attendees={attendees}
                emails={emails}
                joiners={joiners}
                members={members}
                onInviteMember={onInviteMember}
                onRemove={onRemove}
            />
        </div>
    );
}

export { ExternalAttendeeList, ExternalAttendeesField };
