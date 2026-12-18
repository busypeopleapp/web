import type { IE2EEValue } from '@busypeople/ui/hooks/e2ee/context';

const unavailable = () => Promise.reject(new Error('no E2EE provider'));

export default {
    adopt: unavailable,
    devices: [],
    getSecrets: () => Promise.resolve(undefined),
    readLink: unavailable,
    refresh: () => undefined,
    registerAgain: unavailable,
    reloadDevices: () => Promise.resolve(),
    reset: unavailable,
    revoke: unavailable,
    setUp: unavailable,
    startLink: unavailable,
    status: 'loading',
} as IE2EEValue;
