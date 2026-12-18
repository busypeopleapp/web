import type { IBackupValue } from '@busypeople/ui/hooks/e2ee-backup/context';

const unavailable = () => Promise.reject(new Error('no backup provider'));

export default {
    changePassword: unavailable,
    checkPassword: () => Promise.resolve(null),
    queue: () => undefined,
    remove: unavailable,
    restore: unavailable,
    setUp: unavailable,
    status: 'loading',
    unlock: unavailable,
    withheld: [],
} as IBackupValue;
