import type { IAuthValue } from '@busypeople/ui/hooks/auth/context';

export default {
    deviceToken: () => undefined,
    expire: () => undefined,
    logout: () => undefined,
    ready: false,
    reload: () => Promise.resolve(),
    requireEnrollment: () => undefined,
    restricted: false,
    setToken: (_: string) => undefined,
    signedIn: false,
    storeDevice: () => undefined,
    updateUser: (_: object) => undefined,
} as IAuthValue;
