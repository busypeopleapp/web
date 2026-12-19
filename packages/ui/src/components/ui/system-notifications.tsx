import { useCallback, useEffect, useRef, useState } from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import { isKnownNotification } from '@busypeople/lib/notifications/kinds';
import {
    type Notification,
    NotificationText,
} from '@busypeople/ui/components/notification-item';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useNotifications from '@busypeople/ui/hooks/notifications/use';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/** The newest unread notifications read on a frame: a burst fits. */
const NEWEST = 'items=0-4';

/** A notification outside the app's window, as the platform shows it. */
export interface ISystemNotification {
    body: string;
    title: string;
}

interface ISystemNotificationsProps {
    /** Whether the page has the focus: nothing is shown outside it then. */
    hasFocus?: () => boolean;
    /** Shows a notification outside the app's window. */
    notify: (notification: ISystemNotification) => void;
    /** Shows the unread count on the app's icon; 0 takes it away. */
    setBadge: (count: number) => void;
}

/**
 * The member's notifications outside the app's window: the unread count on
 * the app's icon, and a system notification for each new one while the
 * page doesn't have the focus, worded as the bell's list words it. Never
 * for the member's own actions. Renders nothing visible; mounted once in
 * the workspace's layout, inside its providers.
 */
export function SystemNotifications({
    hasFocus = () => document.hasFocus(),
    notify,
    setBadge,
}: ISystemNotificationsProps) {
    const { notifications: api } = useAPI();
    const { signedIn, user } = useAuth();
    const { getLogger } = useLogger();
    const { unread } = useNotifications();
    const { subscribe } = useRealtime();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id;
    const userId = user?.id;
    // Notifications to word, then show.
    const [queue, setQueue] = useState<Notification[]>([]);
    // Those queued already, or unread before this started (the bell has
    // them): never shown.
    const seen = useRef(new Set<string>());
    const focus = useRef(hasFocus);
    useEffect(() => {
        focus.current = hasFocus;
    }, [hasFocus]);

    useEffect(() => {
        setBadge(signedIn ? unread : 0);
    }, [setBadge, signedIn, unread]);
    useEffect(() => () => setBadge(0), [setBadge]);

    useEffect(() => {
        if (!workspaceId || !signedIn) return;
        let active = true;
        const log = getLogger(
            '@busypeople/ui/components/ui/system-notifications',
        );
        api.notificationsGet(workspaceId, NEWEST, true)
            .then(({ data }) => {
                for (const n of data.list) seen.current.add(n.id);
            })
            .catch((err: unknown) =>
                log.debug('notifications not read', describeError(err)),
            );
        const stop = subscribe((frame) => {
            if (frame.type !== 'notification') return;
            if (frame.workspace && frame.workspace !== workspaceId) return;
            if (focus.current()) return;
            // The frame says only its kind: the newest ones say the rest.
            api.notificationsGet(workspaceId, NEWEST, true)
                .then(({ data }) => {
                    if (!active) return;
                    const fresh = data.list.filter(
                        (n) =>
                            !seen.current.has(n.id) &&
                            !n.read_at &&
                            isKnownNotification(n.kind) &&
                            (!n.actor || n.actor !== userId),
                    );
                    if (fresh.length === 0) return;
                    for (const n of fresh) seen.current.add(n.id);
                    // Oldest first, as they came.
                    setQueue((q) => [...q, ...fresh.reverse()]);
                })
                .catch((err: unknown) =>
                    log.debug('notifications not read', describeError(err)),
                );
        });
        return () => {
            active = false;
            stop();
        };
    }, [api, getLogger, signedIn, subscribe, userId, workspaceId]);

    // The product's name, as the page's title says it, without a workspace.
    const title = workspace?.name || 'BusyPeople';
    const show = useCallback(
        (id: string, body: string) => {
            setQueue((q) => q.filter((n) => n.id !== id));
            // Back in the page meanwhile: the bell says it.
            if (!body || focus.current()) return;
            notify({ body, title });
        },
        [notify, title],
    );

    return queue.map((n) => (
        <NotificationText
            key={n.id}
            notification={n}
            onText={(text) => show(n.id, text)}
        />
    ));
}
