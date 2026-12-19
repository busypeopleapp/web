/**
 * The key, in the browser's `localStorage`, of the choice to show
 * notifications on this device: `off` when the user turned them off. A
 * site can't take back a permission the browser gave it: this keeps them
 * off without it.
 */
export const DEVICE_NOTIFICATIONS_KEY = 'busypeople:device-notifications';

/** The browser's permission to show notifications, or none to ask for. */
export type DevicePermission = 'unsupported' | NotificationPermission;

/** Where the choice is kept: `localStorage`, or a stand-in in tests. */
export type DeviceChoiceStore = Pick<
    globalThis.Storage,
    'getItem' | 'removeItem' | 'setItem'
>;

/**
 * Whether notifications show on this device: the browser allows them and
 * the user didn't turn them off here.
 */
export function deviceNotificationsOn(
    permission: DevicePermission,
    store: DeviceChoiceStore,
): boolean {
    return (
        permission === 'granted' &&
        store.getItem(DEVICE_NOTIFICATIONS_KEY) !== 'off'
    );
}

/** Keeps the user's choice for this device. */
export function setDeviceNotifications(
    on: boolean,
    store: DeviceChoiceStore,
): void {
    if (on) store.removeItem(DEVICE_NOTIFICATIONS_KEY);
    else store.setItem(DEVICE_NOTIFICATIONS_KEY, 'off');
}
