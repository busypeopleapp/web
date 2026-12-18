import type { IPrivateChatsValue } from '@busypeople/ui/hooks/private-chats/context';

export default {
    chatState: () => 'unavailable',
    open: () => ({ failure: 'missing-key' }),
    recover: () => Promise.resolve(),
    seal: () => Promise.reject(new Error('no private chats provider')),
    version: 0,
    watch: () => () => undefined,
} as IPrivateChatsValue;
