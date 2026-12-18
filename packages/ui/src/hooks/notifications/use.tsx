import React from 'react';

import NotificationsContext from '@busypeople/ui/hooks/notifications/context';

/** The member's notifications: unread count, marking read. */
const useNotifications = () => React.useContext(NotificationsContext);
export default useNotifications;
