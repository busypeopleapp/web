import * as React from 'react';
import { useForm } from 'react-hook-form';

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
import { DATE_MED, formatDateTimeLocalized } from '@busypeople/lib/time/format';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Badge } from '@busypeople/ui/components/badge';
import { Button } from '@busypeople/ui/components/button';
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from '@busypeople/ui/components/collapsible';
import {
    Form,
    FormInput,
    FormRootError,
    FormSubmit,
    FormSwitch,
} from '@busypeople/ui/components/form';
import { GuestStateBadge } from '@busypeople/ui/components/guest-state-badge';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import {
    pageGuestsSchema,
    type PageGuestsValues,
} from '@busypeople/ui/lib/page-guests-schema';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { ChevronDown, Lock, MailPlus } from 'lucide-react';
import { toast } from 'sonner';

const LOGGER = '@busypeople/ui/components/page-guests';

const EMPTY: PageGuestsValues = { can_approve: true, emails: '' };

interface IPageGuestsProps {
    /** Who reads it: admins are told to turn guest access on, others to ask. */
    admin: boolean;
    className?: string;
    /** The page, which the user manages. */
    documentId: string;
    /** Invites nobody (a read-only workspace); invitations still revoked. */
    readOnly?: boolean;
    /** For admins, while guest access is off: a link to its setting. */
    settingsLink?: React.ReactNode;
}

/**
 * The people without an account invited to a page by email, for those who
 * manage it: who they are and where their invitation stands, each revoked
 * after a confirmation, and a form to invite more. Guest access off: says
 * why instead of the form. A server without guest access: nothing.
 */
function PageGuests({
    admin,
    className,
    documentId,
    readOnly = false,
    settingsLink,
}: IPageGuestsProps) {
    const { __, __n, __p } = useI18N();
    const { documents: api } = useAPI();
    const { getLogger } = useLogger();
    const { workspace } = useWorkspace();
    const { documents, guests, reload } = useWorkspaceSettings();
    const workspaceId = workspace?.id;
    const known = guests.access !== 'unknown';
    const on = guests.access === 'on';
    const canInvite = on && !readOnly;
    const [round, setRound] = React.useState(0);
    const refresh = () => setRound((r) => r + 1);
    // A failure of an action on one of them.
    const [failure, setFailure] = React.useState<null | string>(null);

    const { data, error } = useAPIQuery(
        () =>
            workspaceId && known
                ? api.documentsDocumentIdGuestsGet(workspaceId, documentId)
                : Promise.resolve({ data: null }),
        [api, documentId, known, workspaceId, /* effect dep */ round],
        LOGGER,
    );

    const schema = React.useMemo(
        () =>
            pageGuestsSchema({
                invalid: (text) => __('%s is not a valid email address.', text),
                tooMany: (max) => __('Invite %s people at most at once.', max),
            }),
        [__],
    );
    const form = useForm<PageGuestsValues>({
        defaultValues: EMPTY,
        resolver: zodResolver(schema),
    });

    if (!known) return null;

    const invite = async (emails: string[], canApprove: boolean) => {
        if (!workspaceId) return;
        await api.documentsDocumentIdGuestsPost(workspaceId, documentId, {
            can_approve: canApprove,
            emails,
        });
        refresh();
    };

    /** Why nobody was invited, when it isn't about what was typed. */
    const refused = (err: unknown): string | undefined => {
        getLogger(LOGGER).debug('guests not invited', {
            documentId,
            ...describeError(err),
        });
        const refusal = pageGuestRefusal(err);
        // Turned off meanwhile: the settings, read again, say why.
        if (refusal?.type === 'GuestAccessDisabled') reload();
        return refusal?.message;
    };

    const onSubmit = async (values: PageGuestsValues) => {
        setFailure(null);
        try {
            const emails = splitEmails(values.emails);
            await invite(
                emails,
                // Not offered, so not given.
                documents.approvals && values.can_approve,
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
            form.reset(EMPTY);
        } catch (err) {
            const message = refused(err);
            if (message) {
                form.setError('root', { message });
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

    // Invited again: a new link, their former one stops working.
    const sendNewLink = async (guest: IPageGuest) => {
        setFailure(null);
        try {
            await invite(
                [guest.email],
                documents.approvals && guest.can_approve,
            );
            toast.success(__('A new link was sent to %s.', guest.email));
        } catch (err) {
            setFailure(
                refused(err) ??
                    getServiceError(err)?.fields?.emails?.join(' ') ??
                    __('An error occurred, please try again.'),
            );
        }
    };

    const revoke = async (guest: IPageGuest) => {
        if (!workspaceId) return;
        setFailure(null);
        try {
            await api.documentsDocumentIdGuestsIdDelete(
                workspaceId,
                documentId,
                guest.id,
            );
        } catch (err) {
            getLogger(LOGGER).debug('guest not revoked', {
                documentId,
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

    const active = data?.list.filter(isPageGuestActive) ?? [];
    const past = data?.list.filter((g) => !isPageGuestActive(g)) ?? [];

    return (
        <section
            aria-label={__('External people')}
            className={cn('flex', 'flex-col', 'gap-3', className)}
            data-slot="page-guests"
        >
            <div className={cn('flex', 'flex-col', 'gap-1')}>
                <h3 className={cn('font-medium', 'text-sm')}>
                    {__('External people')}
                </h3>
                <p className={cn('text-muted-foreground', 'text-xs')}>
                    {__(
                        'People without an account, invited by email. They see this page only.',
                    )}
                </p>
            </div>

            {!on && (
                <Alert>
                    <Lock />
                    <AlertDescription>
                        {guests.access === 'instance' ? (
                            __('Guest access is turned off on this instance.')
                        ) : guests.access === 'plan' ? (
                            __(
                                'This workspace’s plan doesn’t include guest access.',
                            )
                        ) : admin ? (
                            <>
                                <p>
                                    {__(
                                        'Guest access is off in this workspace. Turn it on to invite people without an account.',
                                    )}
                                </p>
                                {settingsLink}
                            </>
                        ) : (
                            __(
                                'Guest access is off in this workspace. Ask a workspace admin to turn it on.',
                            )
                        )}
                    </AlertDescription>
                </Alert>
            )}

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
                <Skeleton className={cn('h-10', 'w-full')} />
            ) : (
                <>
                    {active.length > 0 && (
                        <ul
                            aria-label={__('People invited')}
                            className={cn('flex', 'flex-col', 'gap-3')}
                        >
                            {active.map((guest) => (
                                <GuestRow
                                    approvals={documents.approvals}
                                    guest={guest}
                                    key={guest.id}
                                    onNewLink={
                                        canInvite
                                            ? () => void sendNewLink(guest)
                                            : undefined
                                    }
                                    onRevoke={() => void revoke(guest)}
                                />
                            ))}
                        </ul>
                    )}
                    {past.length > 0 && (
                        <Collapsible>
                            <CollapsibleTrigger asChild>
                                <Button
                                    className={cn('-ml-2', 'group')}
                                    size="sm"
                                    type="button"
                                    variant="ghost"
                                >
                                    <ChevronDown
                                        aria-hidden
                                        className={cn(
                                            'group-data-[state=open]:rotate-180',
                                            'transition-transform',
                                        )}
                                    />
                                    {__('Expired or revoked (%s)', past.length)}
                                </Button>
                            </CollapsibleTrigger>
                            <CollapsibleContent>
                                <ul
                                    aria-label={__('Expired or revoked')}
                                    className={cn(
                                        'flex',
                                        'flex-col',
                                        'gap-3',
                                        'pt-2',
                                    )}
                                >
                                    {past.map((guest) => (
                                        <GuestRow
                                            approvals={documents.approvals}
                                            guest={guest}
                                            key={guest.id}
                                            onNewLink={
                                                canInvite
                                                    ? () =>
                                                          void sendNewLink(
                                                              guest,
                                                          )
                                                    : undefined
                                            }
                                        />
                                    ))}
                                </ul>
                            </CollapsibleContent>
                        </Collapsible>
                    )}
                </>
            )}

            {canInvite && (
                <Form
                    className={cn(
                        'border',
                        'border-dashed',
                        'flex',
                        'flex-col',
                        'gap-3',
                        'p-3',
                        'rounded-md',
                    )}
                    form={form}
                    onSubmit={onSubmit}
                >
                    <FormRootError />
                    <FormInput
                        autoComplete="off"
                        control={form.control}
                        description={__n(
                            'Separate several addresses with commas. Each person gets a link that works for %s day.',
                            'Separate several addresses with commas. Each person gets a link that works for %s days.',
                            guests.invitationDays,
                            guests.invitationDays,
                        )}
                        ignorePasswordManagers
                        label={__('Email addresses')}
                        name="emails"
                        placeholder="name@example.com"
                        required
                    />
                    {documents.approvals && (
                        <FormSwitch
                            control={form.control}
                            description={__(
                                'They can approve the page or ask for changes.',
                            )}
                            label={__('Can approve')}
                            name="can_approve"
                        />
                    )}
                    <div>
                        <FormSubmit size="sm">
                            {__p('page-guests', 'Invite')}
                        </FormSubmit>
                    </div>
                </Form>
            )}
        </section>
    );
}

interface IGuestRowProps {
    /** Pages are approved in this workspace: says who can. */
    approvals: boolean;
    guest: IPageGuest;
    /** Sends them a new link: the former one stops working. */
    onNewLink?: () => void;
    onRevoke?: () => void;
}

/** Someone invited: who, where their invitation stands, and its action. */
function GuestRow({ approvals, guest, onNewLink, onRevoke }: IGuestRowProps) {
    const { __, locale } = useI18N();
    const date = (iso: null | string) =>
        iso ? formatDateTimeLocalized(iso, locale, DATE_MED) : '';
    const { email, name, state } = guest;
    return (
        <li
            aria-label={email}
            className={cn('flex', 'gap-3', 'items-center', 'justify-between')}
            data-state={state}
        >
            <div className={cn('flex', 'flex-col', 'gap-0.5', 'min-w-0')}>
                <div
                    className={cn(
                        'flex',
                        'flex-wrap',
                        'gap-x-2',
                        'gap-y-1',
                        'items-center',
                        'min-w-0',
                    )}
                >
                    <span
                        className={cn('text-sm', 'truncate')}
                        title={name ? email : undefined}
                    >
                        {name || email}
                    </span>
                    <GuestStateBadge state={state} />
                    {approvals && guest.can_approve && onRevoke && (
                        <Badge variant="outline">{__('Can approve')}</Badge>
                    )}
                </div>
                <span
                    className={cn(
                        'wrap-break-word',
                        'text-muted-foreground',
                        'text-xs',
                    )}
                >
                    {name && `${email} · `}
                    {state === 'revoked'
                        ? __('Revoked on %s', date(guest.revoked_at))
                        : state === 'expired'
                          ? __('Expired on %s', date(guest.expires_at))
                          : __(
                                'Invited on %s, until %s',
                                date(guest.created_at),
                                date(guest.expires_at),
                            )}
                </span>
            </div>
            {onNewLink && (
                <Button
                    aria-label={__('Send a new link to %s', email)}
                    className={cn('shrink-0')}
                    size={onRevoke ? 'icon-sm' : 'sm'}
                    title={__(
                        'Sends a new link by email. The former one stops working.',
                    )}
                    type="button"
                    variant="outline"
                    onClick={onNewLink}
                >
                    {onRevoke ? <MailPlus /> : __('Send a new link')}
                </Button>
            )}
            {onRevoke && (
                <Button
                    aria-label={__('Revoke the invitation of %s', email)}
                    className={cn('shrink-0')}
                    confirmOnClick={{
                        message: __(
                            'Their link stops working at once. You can invite them again later.',
                        ),
                        title: __('Revoke the invitation of %s?', email),
                    }}
                    size="sm"
                    type="button"
                    variant="outline"
                    onClick={onRevoke}
                >
                    {__('Revoke')}
                </Button>
            )}
        </li>
    );
}

export { PageGuests };
