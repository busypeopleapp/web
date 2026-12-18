import { useState } from 'react';

import { isKnownNotification } from '@busypeople/lib/notifications/kinds';
import { Button } from '@busypeople/ui/components/button';
import {
    type Notification,
    NotificationItem,
} from '@busypeople/ui/components/notification-item';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@busypeople/ui/components/popover';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useNotifications from '@busypeople/ui/hooks/notifications/use';
import { useReferences } from '@busypeople/ui/hooks/references/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Bell } from 'lucide-react';

/** The last notifications shown under the bell. */
const LAST = 'items=0-9';

interface INotificationBellProps {
    className?: string;
    /** Where the full inbox is. */
    inboxHref: string;
}

/**
 * The bell: the unread count on it, and under it the last notifications,
 * marked read when opened, all of them at once, and a link to the inbox.
 */
export function NotificationBell({
    className,
    inboxHref,
}: INotificationBellProps) {
    const { __, __n } = useI18N();
    const { notifications: api } = useAPI();
    const { workspace } = useWorkspace();
    const { markRead, unread, version } = useNotifications();
    const { linkComponent: Link } = useReferences();
    const [open, setOpen] = useState(false);
    const workspaceId = workspace?.id ?? '';
    const { data } = useAPIQuery(
        () =>
            open
                ? api.notificationsGet(workspaceId, LAST)
                : Promise.resolve({ data: null }),
        [api, open, workspaceId, /* effect dep */ version],
        '@busypeople/ui/components/ui/notification-bell',
    );
    const list = (data?.list ?? []).filter((n) => isKnownNotification(n.kind));
    const opened = (n: Notification) => {
        if (!n.read_at) void markRead([n.id]);
        setOpen(false);
    };
    const label = unread
        ? __n(
              '%s unread notification',
              '%s unread notifications',
              unread,
              unread,
          )
        : __('Notifications');

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button
                    aria-label={label}
                    className={cn('relative', className)}
                    data-slot="notification-bell"
                    size="icon"
                    title={label}
                    variant="ghost"
                >
                    <Bell className={cn('size-4')} />
                    {unread > 0 && (
                        <span
                            className={cn(
                                'absolute',
                                'bg-primary',
                                'flex',
                                'h-4',
                                'items-center',
                                'justify-center',
                                'min-w-4',
                                'px-1',
                                'right-0.5',
                                'rounded-full',
                                'text-[10px]',
                                'text-primary-foreground',
                                'top-0.5',
                            )}
                            data-slot="notification-badge"
                        >
                            {unread > 99 ? '99+' : unread}
                        </span>
                    )}
                </Button>
            </PopoverTrigger>
            <PopoverContent
                // The bell sits low in the rail: the panel grows upwards from
                // it, kept off the window's edges.
                align="end"
                className={cn(
                    'flex',
                    'flex-col',
                    'gap-2',
                    'max-h-[min(32rem,calc(100vh-2rem))]',
                    'max-w-[calc(100vw-2rem)]',
                    'overflow-y-auto',
                    'p-2',
                    'w-md',
                )}
                collisionPadding={16}
                side="right"
                sideOffset={8}
            >
                <div
                    className={cn(
                        'flex',
                        'items-center',
                        'justify-between',
                        'px-2',
                    )}
                >
                    <span className={cn('font-medium', 'text-sm')}>
                        {__('Notifications')}
                    </span>
                    {unread > 0 && (
                        <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                                void markRead();
                                setOpen(false);
                            }}
                        >
                            {__('Mark all as read')}
                        </Button>
                    )}
                </div>
                {!data ? (
                    <Skeleton className={cn('h-10', 'w-full')} />
                ) : list.length === 0 ? (
                    <p
                        className={cn(
                            'px-2',
                            'py-4',
                            'text-center',
                            'text-muted-foreground',
                            'text-sm',
                        )}
                    >
                        {__('Nothing new.')}
                    </p>
                ) : (
                    <ul className={cn('flex', 'flex-col')}>
                        {list.map((n) => (
                            <NotificationItem
                                key={n.id}
                                notification={n}
                                onOpen={opened}
                            />
                        ))}
                    </ul>
                )}
                {Link && (
                    <span
                        className={cn('border-t', 'pt-2', 'px-2', 'text-sm')}
                        // After the link navigated (see NotificationItem).
                        onClick={() => setOpen(false)}
                    >
                        <Link
                            className={cn('hover:underline')}
                            href={inboxHref}
                        >
                            {__('See all notifications')}
                        </Link>
                    </span>
                )}
            </PopoverContent>
        </Popover>
    );
}
