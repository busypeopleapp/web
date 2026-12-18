import type { INotificationsValue } from '@busypeople/ui/hooks/notifications/context';

/** Outside a `NotificationsProvider`: none. */
export default {
    markRead: async () => undefined,
    refresh: () => undefined,
    unread: 0,
    version: 0,
} as INotificationsValue;
