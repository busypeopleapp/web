import { DEFAULT_CALL_VOLUMES } from '@busypeople/lib/chats/call-setup';
import type { ICallsValue } from '@busypeople/ui/hooks/calls/context';

const unavailable = () => Promise.reject(new Error('no calls provider'));

export default {
    active: null,
    answer: unavailable,
    answerBot: () => undefined,
    backgroundsSupported: false,
    cancelSetup: () => undefined,
    clearBotLeft: () => undefined,
    clearNotice: () => undefined,
    confirmSetup: () => undefined,
    decline: unavailable,
    dismiss: () => undefined,
    end: unavailable,
    incoming: null,
    inviteBot: unavailable,
    join: unavailable,
    joinEvent: unavailable,
    leave: unavailable,
    notice: null,
    ongoing: new Map(),
    pin: () => undefined,
    refresh: () => undefined,
    removeBot: unavailable,
    screenSharing: false,
    setBackground: unavailable,
    setCentered: unavailable,
    setDevice: unavailable,
    setup: null,
    setVolume: () => undefined,
    toggleCamera: () => undefined,
    toggleMicrophone: () => undefined,
    toggleScreen: unavailable,
    volumes: DEFAULT_CALL_VOLUMES,
} as ICallsValue;
