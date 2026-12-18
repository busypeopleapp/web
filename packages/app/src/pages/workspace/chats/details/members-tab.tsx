import * as React from 'react';

import { BansList } from '@busypeople/app/pages/workspace/chats/details/bans-list';
import { EncryptionPendingBadge } from '@busypeople/app/pages/workspace/chats/details/encryption-pending-badge';
import { VerifiedBadge } from '@busypeople/app/pages/workspace/chats/details/verified-badge';
import {
    privateFailure,
    usePrivateAccess,
    usePrivateMessage,
} from '@busypeople/app/pages/workspace/chats/private-access';
import { useOpenDirect } from '@busypeople/app/pages/workspace/chats/use-open-direct';
import { VerifyDialog } from '@busypeople/app/pages/workspace/chats/verify-dialog';
import type { IChatPermissions } from '@busypeople/lib/chats/permissions';
import { describeError } from '@busypeople/lib/error/describe';
import { getServiceError } from '@busypeople/lib/error/service.error';
import type { ChatsChatOutput as Chat } from '@busypeople/server/client/api';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Badge } from '@busypeople/ui/components/badge';
import { Button } from '@busypeople/ui/components/button';
import { User, UserAvatar } from '@busypeople/ui/components/user';
import { WorkspaceUserPicker } from '@busypeople/ui/components/workspace-user-picker';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQueryPaginated from '@busypeople/ui/hooks/api/use-query-paginated';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useE2EE from '@busypeople/ui/hooks/e2ee/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import {
    Ban,
    MessageSquare,
    Shield,
    ShieldCheck,
    ShieldOff,
    UserMinus,
} from 'lucide-react';

const PAGE_SIZE = 50;

interface IMembersTabProps {
    can: IChatPermissions;
    chat: Chat;
    /** Reloads the chat after a change of its members. */
    onMembersChanged: () => void;
}

/**
 * A chat's members, admins first, with the actions the user may take on
 * them: invite, change roles, remove, ban.
 */
export function MembersTab({ can, chat, onMembersChanged }: IMembersTabProps) {
    const { __ } = useI18N();
    const { chats: api, workspaces: workspacesAPI } = useAPI();
    const { workspace } = useWorkspace();
    const { user } = useAuth();
    const { chats: limits } = useWorkspaceSettings();
    const { getLogger } = useLogger();
    const [version, setVersion] = React.useState(0);
    const [error, setError] = React.useState<string | null>(null);
    const workspaceId = workspace?.id ?? '';
    const direct = useOpenDirect();
    const privateAccess = usePrivateAccess();
    const privateMessage = usePrivateMessage();
    const { status: e2ee } = useE2EE();
    const [verifying, setVerifying] = React.useState<null | string>(null);

    const {
        done,
        items: members,
        sentinelRef,
    } = useAPIQueryPaginated(
        (range) => api.chatsIdMembersGet(workspaceId, chat.id, range),
        PAGE_SIZE,
        [api, workspaceId, chat.id, version],
        '@busypeople/app/pages/workspace/chats/details:members',
    );

    const groupFull =
        chat.kind === 'group' && chat.members_count >= limits.groupMaxMembers;

    // Runs a member action, then reloads the list and the chat.
    const act = (what: string, request: () => Promise<unknown>) => {
        setError(null);
        request()
            .then(() => {
                setVersion((v) => v + 1);
                onMembersChanged();
            })
            .catch((err: unknown) => {
                getLogger(
                    '@busypeople/app/pages/workspace/chats/details:members',
                ).debug(`failed to ${what}`, {
                    chat: chat.id,
                    ...describeError(err),
                });
                setError(
                    getServiceError(err)?.message ??
                        __('The change could not be saved.'),
                );
            });
    };

    return (
        <div className={cn('flex', 'flex-col', 'gap-4')}>
            {can.recorded && (can.remove || can.roles || can.ban) && (
                <Alert variant="warning">
                    <AlertDescription>
                        {__(
                            'Your changes here are recorded in the workspace admin log.',
                        )}
                    </AlertDescription>
                </Alert>
            )}
            {can.invite && (
                <div className={cn('flex', 'flex-col', 'gap-1')}>
                    <WorkspaceUserPicker
                        disabled={groupFull}
                        kind={
                            chat.kind === 'group' ||
                            chat.visibility === 'private'
                                ? 'person'
                                : undefined
                        }
                        notIn={{ chat: chat.id }}
                        placeholder={__('Add someone…')}
                        onPicked={(member) =>
                            act('add a member', () =>
                                api.chatsIdMembersPost(workspaceId, chat.id, {
                                    users: [member.user_id],
                                }),
                            )
                        }
                    />
                    {groupFull && (
                        <p className={cn('text-muted-foreground', 'text-xs')}>
                            {__(
                                'This group is full: it can have at most %d people.',
                                limits.groupMaxMembers,
                            )}
                        </p>
                    )}
                </div>
            )}
            {error && (
                <Alert variant="destructive">
                    <AlertDescription>{error}</AlertDescription>
                </Alert>
            )}
            <ul className={cn('flex', 'flex-col', 'gap-1')}>
                {members.map((m) => {
                    const me = m.user === user?.id;
                    const admin = m.role === 'admin';
                    return (
                        <li
                            className={cn(
                                'flex',
                                'gap-2',
                                'group',
                                'items-center',
                                'py-1',
                            )}
                            key={m.user}
                        >
                            <UserAvatar
                                api={workspacesAPI}
                                id={m.user}
                                presence
                                size="sm"
                                workspaceId={workspaceId}
                            />
                            <User
                                api={workspacesAPI}
                                className={cn('min-w-0', 'text-sm', 'truncate')}
                                id={m.user}
                                workspaceId={workspaceId}
                            />
                            {admin && (
                                <Badge variant="secondary">{__('Admin')}</Badge>
                            )}
                            {!me &&
                                chat.visibility === 'private' &&
                                e2ee === 'ready' && (
                                    <VerifiedBadge user={m.user} />
                                )}
                            {m.pending &&
                                (chat.visibility === 'private' ? (
                                    <EncryptionPendingBadge user={m.user} />
                                ) : (
                                    <Badge
                                        title={__(
                                            'Waiting for an admin to add them',
                                        )}
                                        variant="outline"
                                    >
                                        {__('Pending')}
                                    </Badge>
                                ))}
                            <span className={cn('flex-1')} />
                            {/* Not in a direct chat: it's already theirs. */}
                            {!me &&
                                chat.kind !== 'direct' &&
                                privateAccess !== 'disabled' && (
                                    // On hover (or focus): their direct chat.
                                    <Button
                                        aria-label={__('Direct message')}
                                        className={cn(
                                            'focus-visible:opacity-100',
                                            'group-hover:opacity-100',
                                            'opacity-0',
                                        )}
                                        disabled={direct.busy}
                                        size="icon-sm"
                                        title={__('Direct message')}
                                        variant="ghost"
                                        onClick={() => {
                                            setError(null);
                                            direct
                                                .open(m.user)
                                                .catch((err: unknown) => {
                                                    const reason =
                                                        privateFailure(err);
                                                    setError(
                                                        reason
                                                            ? privateMessage(
                                                                  reason,
                                                              )
                                                            : (getServiceError(
                                                                  err,
                                                              )?.message ??
                                                                  __(
                                                                      'Failed to open the conversation.',
                                                                  )),
                                                    );
                                                });
                                        }}
                                    >
                                        <MessageSquare />
                                    </Button>
                                )}
                            {!me && e2ee === 'ready' && (
                                // On hover (or focus): compare safety codes.
                                <Button
                                    aria-label={__('Verify their identity')}
                                    className={cn(
                                        'focus-visible:opacity-100',
                                        'group-hover:opacity-100',
                                        'opacity-0',
                                    )}
                                    size="icon-sm"
                                    title={__('Verify their identity')}
                                    variant="ghost"
                                    onClick={() => setVerifying(m.user)}
                                >
                                    <ShieldCheck />
                                </Button>
                            )}
                            {!me && can.roles && (
                                <Button
                                    aria-label={
                                        admin
                                            ? __('Make member')
                                            : __('Make admin')
                                    }
                                    size="icon-sm"
                                    title={
                                        admin
                                            ? __('Make member')
                                            : __('Make admin')
                                    }
                                    variant="ghost"
                                    onClick={() =>
                                        act('change a role', () =>
                                            api.chatsIdMembersUserIdPatch(
                                                workspaceId,
                                                chat.id,
                                                m.user,
                                                {
                                                    role: admin
                                                        ? 'member'
                                                        : 'admin',
                                                },
                                            ),
                                        )
                                    }
                                >
                                    {admin ? <ShieldOff /> : <Shield />}
                                </Button>
                            )}
                            {!me && can.remove && (
                                <Button
                                    aria-label={__('Remove from the chat')}
                                    confirmOnClick={{
                                        message: __(
                                            'They will no longer see this chat, unless they join it again.',
                                        ),
                                        title: __('Remove from the chat?'),
                                    }}
                                    size="icon-sm"
                                    title={__('Remove from the chat')}
                                    variant="ghost"
                                    onClick={() =>
                                        act('remove a member', () =>
                                            api.chatsIdMembersUserIdDelete(
                                                workspaceId,
                                                chat.id,
                                                m.user,
                                            ),
                                        )
                                    }
                                >
                                    <UserMinus />
                                </Button>
                            )}
                            {!me && can.ban && (
                                <Button
                                    aria-label={__('Ban from the chat')}
                                    confirmOnClick={{
                                        message: __(
                                            'They will be removed and won’t be able to join it again.',
                                        ),
                                        title: __('Ban from the chat?'),
                                    }}
                                    size="icon-sm"
                                    title={__('Ban from the chat')}
                                    variant="destructive"
                                    onClick={() =>
                                        act('ban a member', () =>
                                            api.chatsIdBansUserIdPut(
                                                workspaceId,
                                                chat.id,
                                                m.user,
                                            ),
                                        )
                                    }
                                >
                                    <Ban />
                                </Button>
                            )}
                        </li>
                    );
                })}
            </ul>
            {!done && (
                <div aria-hidden className={cn('h-4')} ref={sentinelRef} />
            )}
            {can.ban && chat.kind === 'channel' && (
                <BansList
                    chat={chat}
                    version={version}
                    onUnban={(banned) =>
                        act('lift a ban', () =>
                            api.chatsIdBansUserIdDelete(
                                workspaceId,
                                chat.id,
                                banned,
                            ),
                        )
                    }
                />
            )}
            <VerifyDialog
                peer={verifying}
                onOpenChange={(open) => !open && setVerifying(null)}
            />
        </div>
    );
}
