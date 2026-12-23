import React from 'react';

import type {
    IRealtimeConnection,
    IRealtimeFrame,
    RealtimeStatus,
} from '@busypeople/lib/realtime/client';
import type { PresenceStore } from '@busypeople/lib/realtime/presence';
import defaultValue from '@busypeople/ui/hooks/realtime/default';

export interface IRealtimeValue {
    /**
     * Calls the listener each time the socket opens, once caught up: the
     * changes missed came as frames just before. `reconnected` when it was
     * open before: read again what the server doesn't send again (chat
     * events, presence, co-editing). `missed` when changes may be missing:
     * read again everything shown (`useMissedChanges`). Returns the
     * function that stops listening.
     */
    onConnected: (listener: (info: IRealtimeConnection) => void) => () => void;
    /** Presence of the people shown; read it with `usePresence`. */
    presence: PresenceStore;
    /**
     * Sends a frame of the current workspace (`document.join`…). Returns
     * whether it went: nothing is sent while not connected.
     */
    send: (type: string, data: unknown) => boolean;
    /**
     * Says the user is typing in a chat (or one of its threads) of the
     * current workspace. Throttled; does nothing while not connected.
     */
    sendTyping: (chat: string, thread?: string) => void;
    /**
     * The socket's state. `unavailable`: realtime is disabled on this
     * instance, poll instead and hide presence and typing.
     */
    status: RealtimeStatus;
    /**
     * Calls the listener with every frame from the server (all
     * workspaces: check `frame.workspace`). A change may come twice, and
     * many at once after a cut: read again once per burst. Returns the
     * function that stops listening.
     */
    subscribe: (listener: (frame: IRealtimeFrame) => void) => () => void;
    /**
     * Follows a chat of the current workspace the user isn't a member of
     * (a public channel's preview): its events come as for members, again
     * after a reconnect. Returns the function that stops following it.
     * The server ends it by itself on joining, a ban, or the channel made
     * closed, private or deleted.
     */
    watchChat: (chat: string) => () => void;
}

const RealtimeContext = React.createContext<IRealtimeValue>(defaultValue);
RealtimeContext.displayName = '@busypeople/ui/realtime';

export default RealtimeContext;
