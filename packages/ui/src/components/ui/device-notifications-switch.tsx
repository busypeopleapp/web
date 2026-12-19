import { useId, useState } from 'react';

import {
    type DeviceChoiceStore,
    deviceNotificationsOn,
    type DevicePermission,
    setDeviceNotifications,
} from '@busypeople/lib/notifications/device';
import { Label } from '@busypeople/ui/components/label';
import { Switch } from '@busypeople/ui/components/switch';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

/** The browser's side: its permission, and where the choice is kept. */
export interface IDeviceNotificationsBrowser {
    /** The permission, as it is now. */
    permission: () => DevicePermission;
    /** Asks the user for the permission; resolves to their answer. */
    request: () => Promise<NotificationPermission>;
    store: DeviceChoiceStore;
}

/** This browser: the Notification API and `localStorage`. */
const BROWSER: IDeviceNotificationsBrowser = {
    permission: () =>
        'Notification' in window ? Notification.permission : 'unsupported',
    request: () => Notification.requestPermission(),
    store: window.localStorage,
};

/**
 * "Show notifications on this device": turned on, asks the browser for its
 * permission (only then, never on load); turned off, keeps them off here.
 * Blocked in the browser's settings, it says where to allow them. Nothing
 * where the browser can't show notifications.
 */
export function DeviceNotificationsSwitch({
    browser = BROWSER,
}: {
    browser?: IDeviceNotificationsBrowser;
}) {
    const { __ } = useI18N();
    const id = useId();
    // Mirrors the browser's state, which changes only through this switch
    // (or its settings, read again on the next visit).
    const [on, setOn] = useState(() =>
        deviceNotificationsOn(browser.permission(), browser.store),
    );
    const [permission, setPermission] = useState(browser.permission);

    if (permission === 'unsupported') return null;

    const change = async (next: boolean) => {
        setDeviceNotifications(next, browser.store);
        if (next && browser.permission() === 'default') {
            setPermission(await browser.request());
        }
        setOn(deviceNotificationsOn(browser.permission(), browser.store));
    };

    return (
        <div className={cn('flex', 'flex-col', 'gap-1.5')}>
            <Label className={cn('font-normal')} htmlFor={id}>
                <Switch
                    checked={on}
                    disabled={permission === 'denied'}
                    id={id}
                    onCheckedChange={(next) => void change(next)}
                />
                {__('Show notifications on this device')}
            </Label>
            <p className={cn('text-muted-foreground', 'text-sm')}>
                {permission === 'denied'
                    ? __(
                          'Your browser blocks notifications from BusyPeople: allow them in its site settings, then reload the page.',
                      )
                    : __(
                          'New notifications show outside the page while you are in another tab or app.',
                      )}
            </p>
        </div>
    );
}
