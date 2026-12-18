import { useState } from 'react';

import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import { isKnownNotification } from '@busypeople/lib/notifications/kinds';
import {
    type Notification,
    NotificationItem,
} from '@busypeople/ui/components/notification-item';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import { Switch } from '@busypeople/ui/components/switch';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQueryPaginated from '@busypeople/ui/hooks/api/use-query-paginated';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useNotifications from '@busypeople/ui/hooks/notifications/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { CheckCheck } from 'lucide-react';

const PAGE_SIZE = 30;

/**
 * The member's notifications, newest first: unread ones only, or all of
 * them; each marked read when opened, or all at once.
 */
const Inbox = () => {
    const { __ } = useI18N();
    const { notifications: api } = useAPI();
    const { workspace } = useWorkspace();
    const { markRead, unread, version } = useNotifications();
    const [unreadOnly, setUnreadOnly] = useState(false);
    const workspaceId = workspace?.id ?? '';

    const { done, items, loading, resetKey, sentinelRef } =
        useAPIQueryPaginated(
            (range) =>
                api.notificationsGet(
                    workspaceId,
                    range,
                    unreadOnly || undefined,
                ),
            PAGE_SIZE,
            [api, unreadOnly, version, workspaceId],
            '@busypeople/app/pages/workspace/notifications/index',
        );
    const list = items.filter((n) => isKnownNotification(n.kind));

    useCompactPage({
        actions: [
            ...(unread > 0
                ? [
                      {
                          icon: CheckCheck,
                          label: __('Mark all as read'),
                          onClick: () => void markRead(),
                      },
                  ]
                : []),
        ],
        description: __('What concerns you: mentions, and more to come.'),
        title: __('Inbox'),
    });

    const opened = (n: Notification) => {
        if (!n.read_at) void markRead([n.id]);
    };

    return (
        <div
            className={cn('flex', 'flex-col', 'gap-4', 'max-w-2xl')}
            data-slot="inbox"
        >
            <label className={cn('flex', 'gap-2', 'items-center', 'text-sm')}>
                <Switch checked={unreadOnly} onCheckedChange={setUnreadOnly} />
                {__('Unread only')}
            </label>
            {loading && items.length === 0 ? (
                <Skeleton className={cn('h-24', 'w-full')} />
            ) : list.length === 0 && done ? (
                <p className={cn('text-muted-foreground', 'text-sm')}>
                    {unreadOnly
                        ? __('Nothing unread.')
                        : __('No notifications yet.')}
                </p>
            ) : (
                <ul
                    className={cn(
                        'border',
                        'divide-y',
                        'flex',
                        'flex-col',
                        'p-1',
                        'rounded-lg',
                    )}
                    key={resetKey}
                >
                    {list.map((n) => (
                        <NotificationItem
                            key={n.id}
                            notification={n}
                            onOpen={opened}
                        />
                    ))}
                </ul>
            )}
            {!done && <div ref={sentinelRef} />}
        </div>
    );
};

export default Inbox;
