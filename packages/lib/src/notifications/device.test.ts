import {
    DEVICE_NOTIFICATIONS_KEY,
    deviceNotificationsOn,
    setDeviceNotifications,
} from '@busypeople/lib/notifications/device';

import { describe, it } from 'vitest';

function memoryStore() {
    const values = new Map<string, string>();
    return {
        getItem: (key: string) => values.get(key) ?? null,
        removeItem: (key: string) => void values.delete(key),
        setItem: (key: string, value: string) => void values.set(key, value),
    };
}

describe('@busypeople/lib/notifications/device', () => {
    it('is on once the browser allows it', ({ expect }) => {
        const store = memoryStore();
        expect(deviceNotificationsOn('granted', store)).toBe(true);
        expect(deviceNotificationsOn('default', store)).toBe(false);
        expect(deviceNotificationsOn('denied', store)).toBe(false);
        expect(deviceNotificationsOn('unsupported', store)).toBe(false);
    });

    it('stays off once turned off here', ({ expect }) => {
        const store = memoryStore();
        setDeviceNotifications(false, store);
        expect(store.getItem(DEVICE_NOTIFICATIONS_KEY)).toBe('off');
        expect(deviceNotificationsOn('granted', store)).toBe(false);
        setDeviceNotifications(true, store);
        expect(store.getItem(DEVICE_NOTIFICATIONS_KEY)).toBeNull();
        expect(deviceNotificationsOn('granted', store)).toBe(true);
    });
});
