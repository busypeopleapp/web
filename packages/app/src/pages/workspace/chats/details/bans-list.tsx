import { DateTime } from '@busypeople/lib/time/types';
import type { ChatsChatOutput as Chat } from '@busypeople/server/client/api';
import { Button } from '@busypeople/ui/components/button';
import { User, UserAvatar } from '@busypeople/ui/components/user';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQueryPaginated from '@busypeople/ui/hooks/api/use-query-paginated';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Undo2 } from 'lucide-react';

const PAGE_SIZE = 50;

interface IBansListProps {
    chat: Chat;
    /** Lifts a ban, then reloads the lists. */
    onUnban: (user: string) => void;
    /** Changes when the bans may have changed. */
    version: number;
}

/** A channel's banned people, most recent first, each with an Unban button. */
export function BansList({ chat, onUnban, version }: IBansListProps) {
    const { __, locale } = useI18N();
    const { chats: api, workspaces: workspacesAPI } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id ?? '';

    const {
        done,
        items: bans,
        sentinelRef,
    } = useAPIQueryPaginated(
        (range) => api.chatsIdBansGet(workspaceId, chat.id, range),
        PAGE_SIZE,
        [api, workspaceId, chat.id, version],
        '@busypeople/app/pages/workspace/chats/details:bans',
    );

    if (bans.length === 0) return null;
    return (
        <div className={cn('flex', 'flex-col', 'gap-2')}>
            <h3 className={cn('font-medium', 'text-sm')}>{__('Banned')}</h3>
            <ul className={cn('flex', 'flex-col', 'gap-1')}>
                {bans.map((b) => (
                    <li
                        className={cn('flex', 'gap-2', 'items-center', 'py-1')}
                        key={b.user}
                    >
                        <UserAvatar
                            api={workspacesAPI}
                            id={b.user}
                            size="sm"
                            workspaceId={workspaceId}
                        />
                        <div className={cn('flex', 'flex-col', 'min-w-0')}>
                            <User
                                api={workspacesAPI}
                                className={cn('text-sm', 'truncate')}
                                id={b.user}
                                workspaceId={workspaceId}
                            />
                            <span
                                className={cn(
                                    'text-muted-foreground',
                                    'text-xs',
                                )}
                            >
                                {__(
                                    'Banned on %s',
                                    DateTime.fromISO(b.created_at)
                                        .setLocale(locale?.luxonCode ?? 'en-US')
                                        .toLocaleString(DateTime.DATE_MED),
                                )}
                            </span>
                        </div>
                        <span className={cn('flex-1')} />
                        <Button
                            confirmOnClick={{
                                message: __(
                                    'They will be able to join it again.',
                                ),
                                title: __('Lift the ban?'),
                            }}
                            size="sm"
                            variant="outline"
                            onClick={() => onUnban(b.user)}
                        >
                            <Undo2 />
                            {__('Unban')}
                        </Button>
                    </li>
                ))}
            </ul>
            {!done && (
                <div aria-hidden className={cn('h-4')} ref={sentinelRef} />
            )}
        </div>
    );
}
