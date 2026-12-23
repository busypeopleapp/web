import React from 'react';

import { shownEndReason } from '@busypeople/lib/auth/session-end';
import { getServiceError } from '@busypeople/lib/error/service.error';
import {
    type IRealtimeConnection,
    type IRealtimeFrame,
    type IWebSocketLike,
    RealtimeClient,
    type RealtimeStatus,
    RealtimeUnavailableError,
    realtimeSocketURL,
} from '@busypeople/lib/realtime/client';
import { RealtimeCursor } from '@busypeople/lib/realtime/cursor';
import { watchIdle } from '@busypeople/lib/realtime/idle';
import {
    type IPresence,
    PresenceStore,
} from '@busypeople/lib/realtime/presence';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import usePublicSettings from '@busypeople/ui/hooks/public-settings/use';
import RealtimeContext, {
    type IRealtimeValue,
} from '@busypeople/ui/hooks/realtime/context';
import useTransport from '@busypeople/ui/hooks/transport/use';
import useAppState from '@busypeople/ui/hooks/transport/use-app-state';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { onAppBack } from '@busypeople/ui/lib/app-state';

interface IRealtimeProviderProps {
    /** Opens a socket; the transport's by default (for stories). */
    createSocket?: (url: string) => IWebSocketLike;
    /**
     * Gets a socket ticket; `POST /realtime/tickets` by default (for
     * stories). Throws `RealtimeUnavailableError` when realtime is off.
     */
    getTicket?: () => Promise<string>;
    /**
     * How long without input makes the user idle here, in ms; 5 minutes
     * by default (for stories).
     */
    idleAfter?: number;
}

/**
 * Keeps the realtime socket open while logged in, and provides it through
 * {@link RealtimeContext}: frames, typing, presence. Logs out when the
 * server ends the session. Must be inside the API, auth and workspace
 * providers.
 */
export default function RealtimeProvider({
    children,
    createSocket,
    getTicket,
    idleAfter,
}: React.PropsWithChildren<IRealtimeProviderProps>) {
    const {
        ready,
        realtime: api,
        serverURL,
        workspaces: workspacesAPI,
    } = useAPI();
    const {
        createSocket: openSocket,
        idleWhenHidden,
        realtimeCursors,
        reportsIdle,
    } = useTransport();
    const { appState } = useAppState();
    const { realtimeEnabled } = usePublicSettings();
    const { expire, session, signedIn, user } = useAuth();
    const { recheck, workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const logger = React.useMemo(
        () => getLogger('@busypeople/ui/hooks/realtime'),
        [getLogger],
    );

    const [status, setStatus] = React.useState<RealtimeStatus>('idle');
    const [client, setClient] = React.useState<RealtimeClient | null>(null);
    const [presence] = React.useState(() => new PresenceStore());
    const [frameListeners] = React.useState(
        () => new Set<(frame: IRealtimeFrame) => void>(),
    );
    const [connectListeners] = React.useState(
        () => new Set<(info: IRealtimeConnection) => void>(),
    );
    // The chats followed without being a member (previews), by
    // `workspace chat`, with how many places follow each: watched again
    // on every connection, the server forgetting them with the socket.
    const [watched] = React.useState(
        () =>
            new Map<
                string,
                { chat: string; count: number; workspace: string }
            >(),
    );
    // How far each user followed each server's changes, kept across the
    // clients: a new token opens a new socket, which catches up. Not by
    // workspace: the socket is for all of the user's.
    const [cursors] = React.useState(() => new Map<string, RealtimeCursor>());
    // The latest way to end the session, without restarting the socket
    // when it changes.
    const expireRef = React.useRef(expire);
    // The latest workspace lookup, likewise, with its membership probe (not
    // for instance admins, who may look in without being members).
    const recheckRef = React.useRef(recheck);
    const isMemberRef = React.useRef<(() => Promise<unknown>) | undefined>(
        undefined,
    );
    const workspaceId = workspace?.id;
    const userId = user?.id ?? '';
    const instanceAdmin = !!user?.instance_admin;
    React.useEffect(() => {
        isMemberRef.current =
            workspaceId && !instanceAdmin
                ? () => workspacesAPI.workspacesWorkHoursGet(workspaceId)
                : undefined;
    }, [instanceAdmin, workspaceId, workspacesAPI]);
    // The latest API client: a locale or workspace change rebuilds it, but
    // the socket is per user and stays open.
    const apiRef = React.useRef(api);
    React.useEffect(() => {
        expireRef.current = expire;
        apiRef.current = api;
        recheckRef.current = recheck;
    }, [api, expire, recheck]);

    // What the socket is opened for: signed in, and with which session. A
    // new token (a refresh on the web) or session opens it again; the
    // platform's session (`ITransport.session`) has no token in the page,
    // its id stands for it.
    const connection = signedIn ? (session?.token ?? session?.id) : undefined;
    React.useEffect(() => {
        if (!ready || !connection) return;
        // The instance runs no live updates: no socket, poll instead.
        if (!realtimeEnabled) {
            setStatus('unavailable');
            return;
        }
        const key = `${serverURL}|${userId}`;
        const cursor =
            cursors.get(key) ?? new RealtimeCursor(key, realtimeCursors);
        cursors.set(key, cursor);
        const next = new RealtimeClient({
            createSocket: createSocket ?? openSocket,
            cursor,
            getTicket:
                getTicket ??
                (() =>
                    apiRef.current.realtimeTicketsPost().then(
                        (res) => res.data.ticket,
                        (error: unknown) => {
                            const status = (
                                error as { response?: { status?: number } }
                            ).response?.status;
                            if (
                                status === 501 ||
                                getServiceError(error)?.type === 'NoRealtime'
                            ) {
                                throw new RealtimeUnavailableError();
                            }
                            throw error;
                        },
                    )),
            logger,
            onConnected: (info) => {
                // Presence frames may have been missed.
                if (info.reconnected) presence.invalidate();
                for (const { chat, workspace } of watched.values()) {
                    next.send({ chat, type: 'chat.watch', workspace });
                }
                for (const listener of connectListeners) listener(info);
            },
            onFrame: (frame) => {
                if (frame.type === 'presence' && frame.data) {
                    presence.set([frame.data as IPresence]);
                } else if (frame.type === 'error') {
                    logger.warn('server refused a frame', frame.data);
                }
                for (const listener of frameListeners) listener(frame);
            },
            // Ended on the server already: cleared here, with why for the
            // sign-in page (nothing when it signed itself out).
            onSessionEnded: (reason) => {
                logger.info('session ended, signing out', { reason });
                expireRef.current(shownEndReason(reason));
            },
            onStatus: setStatus,
            // Removed from a workspace, or it was deleted: if it's the open
            // one, the app leaves it.
            onWorkspacesChanged: () =>
                recheckRef.current?.(isMemberRef.current),
            socketURL: (ticket, lastEventId) =>
                realtimeSocketURL(serverURL, ticket, lastEventId),
        });
        setClient(next);
        // Idle in this tab (no input for a while): said to the server,
        // which shows the user away once every device is. Unless the
        // platform says it itself.
        const stopIdle = reportsIdle
            ? () => undefined
            : watchIdle(appState, (idle) => next.setIdle(idle), {
                  after: idleAfter,
                  whenHidden: idleWhenHidden,
              });
        next.start();

        // Activity (a key, a touch) keeps the user online.
        const stopActivity = appState.on('activity', () => next.heartbeat());
        // Back (shown, resumed, restored, online): the socket may have died
        // silently, or an attempt hang, while the page was away.
        const stopListening = onAppBack(appState, (type) => {
            next.resume();
            if (type !== 'online') next.heartbeat();
        });

        return () => {
            stopIdle();
            stopActivity();
            stopListening();
            next.stop();
            setClient(null);
        };
    }, [
        appState,
        connectListeners,
        createSocket,
        cursors,
        frameListeners,
        getTicket,
        idleAfter,
        idleWhenHidden,
        logger,
        openSocket,
        presence,
        ready,
        realtimeCursors,
        realtimeEnabled,
        reportsIdle,
        serverURL,
        connection,
        userId,
        watched,
    ]);

    // The socket now, for `watchChat` to stay the same function across
    // connections (its users would otherwise unwatch and watch again).
    const clientRef = React.useRef(client);
    React.useEffect(() => {
        clientRef.current = client;
    }, [client]);
    const watchChat = React.useCallback(
        (chat: string) => {
            if (!workspaceId) return () => undefined;
            const workspace = workspaceId;
            const key = `${workspace} ${chat}`;
            const entry = watched.get(key);
            if (entry) {
                entry.count++;
            } else {
                watched.set(key, { chat, count: 1, workspace });
                clientRef.current?.send({
                    chat,
                    type: 'chat.watch',
                    workspace,
                });
            }
            let done = false;
            return () => {
                if (done) return;
                done = true;
                const current = watched.get(key);
                if (!current || --current.count > 0) return;
                watched.delete(key);
                clientRef.current?.send({
                    chat,
                    type: 'chat.unwatch',
                    workspace,
                });
            };
        },
        [watched, workspaceId],
    );

    const value = React.useMemo<IRealtimeValue>(
        () => ({
            onConnected: (listener) => {
                connectListeners.add(listener);
                return () => connectListeners.delete(listener);
            },
            presence,
            send: (type, data) =>
                !!workspaceId &&
                !!client?.send({ data, type, workspace: workspaceId }),
            sendTyping: (chat, thread) => {
                if (workspaceId) client?.sendTyping(workspaceId, chat, thread);
            },
            status,
            subscribe: (listener) => {
                frameListeners.add(listener);
                return () => frameListeners.delete(listener);
            },
            watchChat,
        }),
        [
            client,
            connectListeners,
            frameListeners,
            presence,
            status,
            watchChat,
            workspaceId,
        ],
    );

    return (
        <RealtimeContext.Provider value={value}>
            {children}
        </RealtimeContext.Provider>
    );
}
