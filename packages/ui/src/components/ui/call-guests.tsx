import * as React from 'react';
import { useForm } from 'react-hook-form';

import { MAX_CALL_GUESTS } from '@busypeople/lib/calendars/event-call';
import { callPeople } from '@busypeople/lib/chats/calls';
import { describeError } from '@busypeople/lib/error/describe';
import {
    getServiceError,
    isNotFoundError,
} from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import { splitEmails } from '@busypeople/lib/guests/emails';
import {
    type IPageGuest,
    isPageGuestActive,
    pageGuestRefusal,
} from '@busypeople/lib/guests/page-guests';
import type { CallsrestCallOutput as Call } from '@busypeople/server/client/api';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import {
    Form,
    FormInput,
    FormRootError,
    FormSubmit,
} from '@busypeople/ui/components/form';
import { GuestStateBadge } from '@busypeople/ui/components/guest-state-badge';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@busypeople/ui/components/popover';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import {
    callGuestsSchema,
    type CallGuestsValues,
} from '@busypeople/ui/lib/call-guests-schema';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { UserPlus } from 'lucide-react';
import { toast } from 'sonner';

const LOGGER = '@busypeople/ui/components/call-guests';

interface ICallGuestsProps {
    call: Call;
    /** The public channel of the call, which the user started. */
    chatId: string;
}

/**
 * "Invite by email", in the call of a public channel, for who started it:
 * the people without an account invited, each revoked after a
 * confirmation, and a form to invite more. Everything ends with the call.
 */
function CallGuests({ call, chatId }: ICallGuestsProps) {
    const { __ } = useI18N();
    return (
        <Popover>
            <PopoverTrigger asChild>
                <Button type="button" variant="outline">
                    <UserPlus />
                    {__('Invite by email')}
                </Button>
            </PopoverTrigger>
            <PopoverContent
                aria-label={__('External people')}
                className={cn(
                    'flex',
                    'flex-col',
                    'gap-3',
                    'max-h-[min(70vh,36rem)]',
                    'overflow-y-auto',
                    'w-80',
                )}
                collisionPadding={16}
                data-slot="call-guests"
                side="top"
            >
                <Invited call={call} chatId={chatId} />
            </PopoverContent>
        </Popover>
    );
}

function Invited({ call, chatId }: ICallGuestsProps) {
    const { __, __n, __p } = useI18N();
    const { chats: api } = useAPI();
    const { getLogger } = useLogger();
    const { workspace } = useWorkspace();
    const { reload } = useWorkspaceSettings();
    const workspaceId = workspace?.id;
    const callId = call.id;
    const [round, setRound] = React.useState(0);
    const refresh = () => setRound((r) => r + 1);
    const [failure, setFailure] = React.useState<null | string>(null);
    // Someone came in: where their invitation stands changed.
    const people = callPeople(call);
    const present = [...people].sort().join(' ');

    const { data, error } = useAPIQuery(
        () =>
            workspaceId
                ? api.chatsIdCallsCallIdGuestsGet(workspaceId, chatId, callId)
                : Promise.resolve({ data: null }),
        [
            api,
            callId,
            chatId,
            /* effect dep */ present,
            /* effect dep */ round,
            workspaceId,
        ],
        LOGGER,
    );
    const active = data?.list.filter(isPageGuestActive) ?? [];
    const invited = active.map((g) => g.email);
    const room = MAX_CALL_GUESTS - invited.length;

    const schema = callGuestsSchema(
        {
            invalid: (text) => __('%s is not a valid email address.', text),
            tooMany: (max) =>
                __n(
                    'You can invite %d more person to this call.',
                    'You can invite %d more people to this call.',
                    max,
                    max,
                ),
        },
        invited,
        room,
    );
    const form = useForm<CallGuestsValues>({
        defaultValues: { emails: '' },
        resolver: zodResolver(schema),
    });

    const onSubmit = async ({ emails: text }: CallGuestsValues) => {
        if (!workspaceId) return;
        setFailure(null);
        const emails = splitEmails(text);
        try {
            await api.chatsIdCallsCallIdGuestsPost(
                workspaceId,
                chatId,
                callId,
                { emails },
            );
            toast.success(
                __n(
                    'Invitation sent to %2$s.',
                    '%1$s invitations sent.',
                    emails.length,
                    emails.length,
                    emails[0],
                ),
            );
            form.reset({ emails: '' });
            refresh();
        } catch (err) {
            getLogger(LOGGER).debug('guests not invited to a call', {
                callId,
                ...describeError(err),
            });
            const refusal = pageGuestRefusal(err);
            if (refusal) {
                // Turned off meanwhile: read again, this goes.
                if (refusal.type === 'GuestAccessDisabled') reload();
                form.setError('root', { message: refusal.message });
            } else if (!setServiceErrors(form, err)) {
                form.setError('root', {
                    message: __('An error occurred, please try again.'),
                });
            } else if (getServiceError(err)?.fields?.emails) {
                // Said on the field: enough.
                form.clearErrors('root');
            }
        }
    };

    const revoke = async (guest: IPageGuest) => {
        if (!workspaceId) return;
        setFailure(null);
        try {
            await api.chatsIdCallsCallIdGuestsInvitationDelete(
                workspaceId,
                chatId,
                callId,
                guest.id,
            );
        } catch (err) {
            getLogger(LOGGER).debug('guest of a call not revoked', {
                callId,
                id: guest.id,
                ...describeError(err),
            });
            // Gone already: the list, read again, says so.
            if (!isNotFoundError(err)) {
                setFailure(__('The invitation could not be revoked.'));
                return;
            }
        }
        refresh();
    };

    return (
        <>
            <div className={cn('flex', 'flex-col', 'gap-1')}>
                <h3 className={cn('font-medium', 'text-sm')}>
                    {__('External people')}
                </h3>
                <p className={cn('text-muted-foreground', 'text-xs')}>
                    {__(
                        'People without an account. They join this call only, without its chat, and their link stops working when it ends.',
                    )}
                </p>
                {data && people.length < 2 && active.length === 0 && (
                    <p className={cn('text-xs')}>
                        {__(
                            'You are alone: the call ends after a minute, unless you invite someone.',
                        )}
                    </p>
                )}
            </div>
            {failure && (
                <Alert variant="destructive">
                    <AlertDescription>{failure}</AlertDescription>
                </Alert>
            )}
            {error && !data ? (
                <Alert variant="destructive">
                    <AlertDescription>
                        {__('The people invited could not be loaded.')}
                    </AlertDescription>
                </Alert>
            ) : !data ? (
                <Skeleton className={cn('h-8', 'w-full')} />
            ) : (
                active.length > 0 && (
                    <ul
                        aria-label={__('People invited')}
                        className={cn('flex', 'flex-col', 'gap-2')}
                    >
                        {active.map((guest) => (
                            <li
                                aria-label={guest.email}
                                className={cn('flex', 'gap-2', 'items-center')}
                                key={guest.id}
                            >
                                <span
                                    className={cn(
                                        'flex-1',
                                        'min-w-0',
                                        'text-sm',
                                        'truncate',
                                    )}
                                    title={guest.email}
                                >
                                    {guest.name || guest.email}
                                </span>
                                <GuestStateBadge state={guest.state} />
                                <Button
                                    aria-label={__(
                                        'Revoke the invitation of %s',
                                        guest.email,
                                    )}
                                    className={cn('shrink-0')}
                                    confirmOnClick={{
                                        message: __(
                                            'Their link stops working, and they leave the call at once.',
                                        ),
                                        title: __(
                                            'Revoke the invitation of %s?',
                                            guest.email,
                                        ),
                                    }}
                                    size="sm"
                                    type="button"
                                    variant="outline"
                                    onClick={() => void revoke(guest)}
                                >
                                    {__('Revoke')}
                                </Button>
                            </li>
                        ))}
                    </ul>
                )
            )}
            {data && room <= 0 ? (
                <p className={cn('text-muted-foreground', 'text-xs')}>
                    {__(
                        'A call takes %d people from outside the workspace at most. Revoke an invitation to invite someone else.',
                        MAX_CALL_GUESTS,
                    )}
                </p>
            ) : (
                // Not waiting for the list: a minute is short.
                <Form
                    className={cn('flex', 'flex-col', 'gap-3')}
                    form={form}
                    onSubmit={onSubmit}
                >
                    <FormRootError />
                    <FormInput
                        autoComplete="off"
                        control={form.control}
                        description={__(
                            'Separate several addresses with commas: %d people at most.',
                            MAX_CALL_GUESTS,
                        )}
                        ignorePasswordManagers
                        label={__('Email addresses')}
                        name="emails"
                        placeholder="name@example.com"
                        required
                    />
                    <div>
                        <FormSubmit size="sm">
                            {__p('page-guests', 'Invite')}
                        </FormSubmit>
                    </div>
                </Form>
            )}
        </>
    );
}

export { CallGuests };
