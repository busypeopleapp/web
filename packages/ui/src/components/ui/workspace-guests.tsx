import * as React from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import { isNotFoundError } from '@busypeople/lib/error/service.error';
import { DATE_MED, formatDateTimeLocalized } from '@busypeople/lib/time/format';
import type {
    GuestsInvitationOutput,
    GuestsrestInvitationOutput,
} from '@busypeople/server/client/api';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import { GuestStateBadge } from '@busypeople/ui/components/guest-state-badge';
import { Label } from '@busypeople/ui/components/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@busypeople/ui/components/select';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import { User } from '@busypeople/ui/components/user';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQueryPaginated from '@busypeople/ui/hooks/api/use-query-paginated';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import type { LinkComponent } from '@busypeople/ui/layout/dashboard';
import { cn } from '@busypeople/ui/lib/utils';

import { CalendarDays, FileText, Hash, Mail } from 'lucide-react';

const LOGGER = '@busypeople/ui/components/workspace-guests';

/** Invitations read per page. */
const PAGE_SIZE = 50;

type State = GuestsrestInvitationOutput['state'];

interface IWorkspaceGuestsProps {
    /** Renders the links to what they open (the router's). */
    linkComponent?: LinkComponent;
}

/**
 * Everyone from outside the workspace its members invited to a page or a
 * call, for its admins: what each invitation opens, who sent it and where
 * it stands, the last first, page by page. Any of them is revoked after a
 * confirmation.
 */
function WorkspaceGuests({ linkComponent = 'a' }: IWorkspaceGuestsProps) {
    const { __, __p } = useI18N();
    const { guests: api } = useAPI();
    const { getLogger } = useLogger();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id ?? '';
    const filterId = React.useId();
    const [state, setState] = React.useState<'all' | State>('all');
    // Revoked from here, and when: the list keeps its place.
    const [revoked, setRevoked] = React.useState<ReadonlyMap<string, string>>(
        () => new Map(),
    );
    const [failed, setFailed] = React.useState(false);

    const { done, error, items, loading, sentinelRef } = useAPIQueryPaginated(
        (range) =>
            api.guestsGet(
                workspaceId,
                range,
                state === 'all' ? undefined : state,
            ),
        PAGE_SIZE,
        [api, state, workspaceId],
        LOGGER,
    );

    const revoke = async (id: string) => {
        setFailed(false);
        try {
            await api.guestsIdDelete(workspaceId, id);
        } catch (err) {
            getLogger(LOGGER).debug('guest not revoked', {
                id,
                ...describeError(err),
            });
            // Gone already: it opens nothing any more either.
            if (!isNotFoundError(err)) {
                setFailed(true);
                return;
            }
        }
        setRevoked((all) => new Map(all).set(id, new Date().toISOString()));
    };

    return (
        <div
            className={cn('flex', 'flex-col', 'gap-4')}
            data-slot="workspace-guests"
        >
            <div className={cn('flex', 'gap-2', 'items-center')}>
                <Label htmlFor={filterId}>{__p('guest-filter', 'State')}</Label>
                <Select
                    value={state}
                    onValueChange={(value) => {
                        setFailed(false);
                        setState(value as 'all' | State);
                    }}
                >
                    <SelectTrigger className={cn('w-44')} id={filterId}>
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">
                            {__p('guest-filter', 'All')}
                        </SelectItem>
                        <SelectItem value="pending">
                            {__p('guest-state', 'Pending')}
                        </SelectItem>
                        <SelectItem value="accepted">
                            {__p('guest-state', 'Accepted')}
                        </SelectItem>
                        <SelectItem value="expired">
                            {__p('guest-state', 'Expired')}
                        </SelectItem>
                        <SelectItem value="revoked">
                            {__p('guest-state', 'Revoked')}
                        </SelectItem>
                    </SelectContent>
                </Select>
            </div>

            {failed && (
                <Alert variant="destructive">
                    <AlertDescription>
                        {__('The invitation could not be revoked.')}
                    </AlertDescription>
                </Alert>
            )}

            {items.length > 0 && (
                <ul
                    aria-label={__('External people')}
                    className={cn('border', 'divide-y', 'rounded-md')}
                >
                    {items.map((item) => {
                        const at = revoked.get(item.id);
                        return (
                            <GuestItem
                                guest={
                                    at
                                        ? {
                                              ...item,
                                              revoked_at: at,
                                              state: 'revoked',
                                          }
                                        : item
                                }
                                key={item.id}
                                linkComponent={linkComponent}
                                workspaceId={workspaceId}
                                onRevoke={() => void revoke(item.id)}
                            />
                        );
                    })}
                </ul>
            )}
            {!loading && !error && items.length === 0 && (
                <p
                    className={cn(
                        'border',
                        'border-dashed',
                        'p-6',
                        'rounded-md',
                        'text-center',
                        'text-muted-foreground',
                        'text-sm',
                    )}
                >
                    {state === 'all'
                        ? __('Nobody from outside the workspace was invited.')
                        : __('No invitation in this state.')}
                </p>
            )}
            {error && (
                <Alert variant="destructive">
                    <AlertDescription>
                        {__('The people invited could not be loaded.')}
                    </AlertDescription>
                </Alert>
            )}
            {loading && <Skeleton className={cn('h-16', 'w-full')} />}
            {!done && (
                <div aria-hidden className={cn('h-1')} ref={sentinelRef} />
            )}
        </div>
    );
}

interface IGuestItemProps {
    guest: GuestsInvitationOutput;
    linkComponent: LinkComponent;
    onRevoke: () => void;
    workspaceId: string;
}

/** An invitation: who, where it stands, what it opens and who sent it. */
function GuestItem({
    guest,
    linkComponent,
    onRevoke,
    workspaceId,
}: IGuestItemProps) {
    const { __, locale } = useI18N();
    const { workspaces } = useAPI();
    const { email, name, state } = guest;
    const date = (iso: null | string) =>
        iso ? formatDateTimeLocalized(iso, locale, DATE_MED) : '';
    return (
        <li
            aria-label={email}
            className={cn(
                'flex',
                'flex-wrap',
                'gap-3',
                'items-center',
                'justify-between',
                'px-4',
                'py-3',
            )}
            data-state={state}
        >
            <div
                className={cn(
                    'flex',
                    'flex-1',
                    'flex-col',
                    'gap-1',
                    'min-w-56',
                )}
            >
                <div
                    className={cn(
                        'flex',
                        'flex-wrap',
                        'gap-x-2',
                        'gap-y-1',
                        'items-center',
                        'text-sm',
                    )}
                >
                    <span className={cn('font-medium', 'wrap-anywhere')}>
                        {name || email}
                    </span>
                    {name && (
                        <span
                            className={cn(
                                'text-muted-foreground',
                                'wrap-anywhere',
                            )}
                        >
                            {email}
                        </span>
                    )}
                    <GuestStateBadge state={state} />
                </div>
                <GuestTarget guest={guest} linkComponent={linkComponent} />
                <div
                    className={cn(
                        'flex',
                        'flex-wrap',
                        'gap-x-1',
                        'text-muted-foreground',
                        'text-xs',
                    )}
                >
                    <span>
                        {state === 'revoked'
                            ? __('Revoked on %s', date(guest.revoked_at))
                            : state === 'expired'
                              ? __('Expired on %s', date(guest.expires_at))
                              : guest.expires_at
                                ? __(
                                      'Invited on %s, until %s',
                                      date(guest.created_at),
                                      date(guest.expires_at),
                                  )
                                : __('Invited on %s', date(guest.created_at))}
                    </span>
                    {guest.invited_by && (
                        <>
                            <span aria-hidden>·</span>
                            <User
                                api={workspaces}
                                id={guest.invited_by}
                                workspaceId={workspaceId}
                            />
                        </>
                    )}
                </div>
            </div>
            {(state === 'accepted' || state === 'pending') && (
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

/**
 * What an invitation opens. A private event isn't named, nor one deleted;
 * a kind this app doesn't know yet is only said to be one.
 */
function GuestTarget({
    guest: { chat, document, event },
    linkComponent: Link,
}: Pick<IGuestItemProps, 'guest' | 'linkComponent'>) {
    const { __ } = useI18N();
    const [Icon, label, href] = document
        ? ([
              FileText,
              document.name || __('Untitled'),
              `/docs/${encodeURIComponent(document.id)}`,
          ] as const)
        : chat
          ? ([
                Hash,
                __('Call in %s', chat.name),
                `/chats/${encodeURIComponent(chat.id)}`,
            ] as const)
          : event
            ? ([
                  CalendarDays,
                  event.title === null
                      ? __('A private event')
                      : event.title || __('Untitled'),
                  null,
              ] as const)
            : ([Mail, __('An invitation'), null] as const);
    return (
        <span
            className={cn('flex', 'gap-1.5', 'items-center', 'text-sm')}
            data-slot="guest-target"
        >
            <Icon
                aria-hidden
                className={cn('shrink-0', 'size-4', 'text-muted-foreground')}
            />
            {href ? (
                <Link
                    className={cn('hover:underline', 'wrap-anywhere')}
                    href={href}
                >
                    {label}
                </Link>
            ) : (
                <span className={cn('wrap-anywhere')}>{label}</span>
            )}
        </span>
    );
}

export { WorkspaceGuests };
