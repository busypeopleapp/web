import React from 'react';

import defaultValue from '@busypeople/ui/hooks/notifications/default';

export interface INotificationsValue {
    /** Marks these notifications read; none: all of them. */
    markRead: (ids?: string[]) => Promise<void>;
    /** Reads the unread count again. */
    refresh: () => void;
    /** Unread notifications, for the bell's badge. */
    unread: number;
    /** Changes whenever notifications may have changed: lists read again. */
    version: number;
}

const NotificationsContext =
    React.createContext<INotificationsValue>(defaultValue);
NotificationsContext.displayName = '@busypeople/ui/notifications';

export default NotificationsContext;
