import React from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import useAPI from '@busypeople/ui/hooks/api/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import NotificationsContext, {
    type INotificationsValue,
} from '@busypeople/ui/hooks/notifications/context';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useMissedChanges from '@busypeople/ui/hooks/realtime/use-missed-changes';
import useAppState from '@busypeople/ui/hooks/transport/use-app-state';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/**
 * The member's notifications in the workspace: the unread count, read
 * again when one comes, when some are read on any device, and when the
 * window comes back in focus; and marking them read.
 */
const NotificationsProvider = ({ children }: { children: React.ReactNode }) => {
    const { notifications: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const { subscribe } = useRealtime();
    const { appState } = useAppState();
    const workspaceId = workspace?.id;
    const [unread, setUnread] = React.useState(0);
    const [version, setVersion] = React.useState(0);

    const refresh = React.useCallback(() => setVersion((v) => v + 1), []);

    React.useEffect(() => {
        if (!workspaceId) return;
        let cancelled = false;
        api.notificationsUnreadCountGet(workspaceId)
            .then((res) => {
                if (!cancelled) setUnread(res.data.unread);
            })
            .catch((err: unknown) => {
                getLogger('@busypeople/ui/hooks/notifications/provider').debug(
                    'unread count not read',
                    describeError(err),
                );
            });
        return () => {
            cancelled = true;
        };
    }, [api, getLogger, workspaceId, /* effect dep */ version]);

    // A notification for this member, or some they read here or on another
    // device (`notifications.read`): count and lists read again.
    React.useEffect(
        () =>
            subscribe((frame) => {
                if (
                    frame.type === 'notification' ||
                    (frame.type === 'notifications.read' &&
                        frame.workspace === workspaceId)
                ) {
                    refresh();
                }
            }),
        [refresh, subscribe, workspaceId],
    );
    useMissedChanges(refresh);

    React.useEffect(() => {
        return appState.on('focus', refresh);
    }, [appState, refresh]);

    const markRead = React.useCallback(
        async (ids?: string[]) => {
            if (!workspaceId) return;
            try {
                await api.notificationsReadPost(
                    workspaceId,
                    ids ? { ids } : {},
                );
            } catch (err) {
                getLogger('@busypeople/ui/hooks/notifications/provider').debug(
                    'notifications not marked read',
                    describeError(err),
                );
            }
            refresh();
        },
        [api, getLogger, refresh, workspaceId],
    );

    const value = React.useMemo<INotificationsValue>(
        () => ({ markRead, refresh, unread, version }),
        [markRead, refresh, unread, version],
    );
    return (
        <NotificationsContext.Provider value={value}>
            {children}
        </NotificationsContext.Provider>
    );
};

export default NotificationsProvider;
