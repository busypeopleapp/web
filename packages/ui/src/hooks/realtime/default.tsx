import { PresenceStore } from '@busypeople/lib/realtime/presence';
import type { IRealtimeValue } from '@busypeople/ui/hooks/realtime/context';

const noop = () => () => undefined;

export default {
    onConnected: noop,
    presence: new PresenceStore(),
    send: () => false,
    sendTyping: () => undefined,
    status: 'idle',
    subscribe: noop,
    watchChat: () => () => undefined,
} as IRealtimeValue;
