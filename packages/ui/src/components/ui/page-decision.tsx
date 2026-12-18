import * as React from 'react';

import {
    DATETIME_MED,
    formatDateTimeLocalized,
} from '@busypeople/lib/time/format';
import type { DocumentsApprovalOutput } from '@busypeople/server/client/api';
import { Avatar } from '@busypeople/ui/components/avatar';
import { Badge } from '@busypeople/ui/components/badge';
import { Button } from '@busypeople/ui/components/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@busypeople/ui/components/dialog';
import {
    type IDecidedPage,
    PageDecisionTask,
} from '@busypeople/ui/components/page-decision-task';
import { ReferenceChip } from '@busypeople/ui/components/reference-chip';
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@busypeople/ui/components/tooltip';
import { User, UserAvatar } from '@busypeople/ui/components/user';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import {
    useMember,
    useMemberName,
} from '@busypeople/ui/hooks/members/use-member';
import { cn } from '@busypeople/ui/lib/utils';

import { Check, ListTodo, MessageSquareWarning } from 'lucide-react';

interface IPageDecisionProps {
    /** Changes asked for can be made a task (not in a read-only workspace). */
    canMakeTask: boolean;
    decision: DocumentsApprovalOutput;
    page: IDecidedPage;
    workspaceId: string;
}

/**
 * A decision on a page, of a member or of someone outside the workspace:
 * approved or changes requested. Who, on hover; a click opens the whole of
 * it, with the note, and changes asked for can be made a task there.
 */
function PageDecision({
    canMakeTask,
    decision,
    page,
    workspaceId,
}: IPageDecisionProps) {
    const { __, __p, locale } = useI18N();
    const { workspaces: api } = useAPI();
    const { created_at, guest, note, user, version } = decision;
    const { member } = useMember(api, workspaceId, user);
    const nameOf = useMemberName();
    const approved = decision.decision === 'approved';
    const [making, setMaking] = React.useState(false);
    // The task made from it, until the page is left.
    const [task, setTask] = React.useState<null | string>(null);

    const avatar = user ? (
        <UserAvatar api={api} id={user} size="sm" workspaceId={workspaceId} />
    ) : guest ? (
        <Avatar colorKey={guest.id} name={guest.name} size="sm" />
    ) : null;
    const mark = approved ? (
        <Check
            aria-label={__('Approved')}
            className={cn('shrink-0', 'size-3.5', 'text-green-600')}
        />
    ) : (
        <MessageSquareWarning
            aria-label={__('Changes requested')}
            className={cn('shrink-0', 'size-3.5', 'text-amber-600')}
        />
    );

    return (
        <Dialog onOpenChange={(open) => !open && setMaking(false)}>
            <Tooltip>
                <TooltipTrigger asChild>
                    <DialogTrigger
                        className={cn(
                            'border',
                            'cursor-pointer',
                            'flex',
                            'focus-visible:ring-[3px]',
                            'focus-visible:ring-ring/50',
                            'gap-1.5',
                            'hover:bg-accent',
                            'items-center',
                            'outline-none',
                            'pl-0.5',
                            'pr-2',
                            'py-0.5',
                            'rounded-full',
                            'text-xs',

                            approved
                                ? 'border-green-500/40'
                                : 'border-amber-500/40',
                        )}
                        data-decision={decision.decision}
                        data-slot="page-decision"
                        type="button"
                    >
                        {avatar}
                        {mark}
                    </DialogTrigger>
                </TooltipTrigger>
                <TooltipContent>
                    <span className={cn('font-medium')}>
                        {user ? (
                            <User
                                api={api}
                                id={user}
                                workspaceId={workspaceId}
                            />
                        ) : guest ? (
                            __('%s (external)', guest.name)
                        ) : null}
                    </span>{' '}
                    {approved ? __('approved it') : __('asked for changes')}
                </TooltipContent>
            </Tooltip>
            <DialogContent
                className={cn('sm:max-w-md')}
                data-slot="page-decision-dialog"
            >
                <DialogHeader>
                    <DialogTitle>
                        {approved ? __('Approved') : __('Changes requested')}
                    </DialogTitle>
                    <DialogDescription>
                        {__(
                            'Version %d, on %s',
                            version,
                            formatDateTimeLocalized(
                                created_at,
                                locale,
                                DATETIME_MED,
                            ),
                        )}
                    </DialogDescription>
                </DialogHeader>
                <div className={cn('flex', 'gap-2', 'items-center', 'min-w-0')}>
                    {avatar}
                    <div className={cn('flex', 'flex-col', 'min-w-0')}>
                        <span
                            className={cn(
                                'flex',
                                'flex-wrap',
                                'font-medium',
                                'gap-2',
                                'items-center',
                                'text-sm',
                                'wrap-anywhere',
                            )}
                        >
                            {user ? (
                                <User
                                    api={api}
                                    id={user}
                                    workspaceId={workspaceId}
                                />
                            ) : (
                                guest?.name
                            )}
                            {guest && (
                                <Badge variant="outline">
                                    {__p('attendee', 'External')}
                                </Badge>
                            )}
                        </span>
                        {guest && (
                            // Who they are: their address says it, not the
                            // name they gave.
                            <span
                                className={cn(
                                    'text-muted-foreground',
                                    'text-xs',
                                    'wrap-anywhere',
                                )}
                            >
                                {guest.email}
                            </span>
                        )}
                    </div>
                </div>
                {note ? (
                    <p
                        className={cn(
                            'bg-muted',
                            'max-h-[40dvh]',
                            'overflow-y-auto',
                            'p-3',
                            'rounded-md',
                            'text-sm',
                            'whitespace-pre-wrap',
                            'wrap-anywhere',
                        )}
                        data-slot="page-decision-note"
                    >
                        {note}
                    </p>
                ) : (
                    <p className={cn('text-muted-foreground', 'text-sm')}>
                        {__('No message.')}
                    </p>
                )}
                {approved ? null : task ? (
                    <p
                        className={cn(
                            'flex',
                            'flex-wrap',
                            'gap-2',
                            'items-center',
                            'text-sm',
                        )}
                        role="status"
                    >
                        {__('Task created:')}
                        <ReferenceChip id={task} kind="task" />
                    </p>
                ) : making ? (
                    <PageDecisionTask
                        note={note}
                        page={page}
                        who={guest?.name ?? (member ? nameOf(member) : null)}
                        workspaceId={workspaceId}
                        onCreated={setTask}
                    />
                ) : canMakeTask ? (
                    <Button
                        className={cn('justify-self-start')}
                        type="button"
                        variant="outline"
                        onClick={() => setMaking(true)}
                    >
                        <ListTodo />
                        {__('Make it a task')}
                    </Button>
                ) : null}
            </DialogContent>
        </Dialog>
    );
}

export { PageDecision };
