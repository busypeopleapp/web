import {
    PreferencesItem,
    PreferencesSection,
} from '@busypeople/app/pages/common/preferences/section';
import { DeviceNotificationsSwitch } from '@busypeople/ui/components/device-notifications-switch';
import useI18N from '@busypeople/ui/hooks/i18n/use';

/**
 * Notifications outside the page, in this browser: off until the user
 * turns them on here, which asks the browser for its permission.
 */
export function DeviceNotificationsSection() {
    const { __ } = useI18N();
    return (
        <PreferencesSection
            description={__(
                'New notifications, shown by your system while BusyPeople is in the background.',
            )}
            id="device-notifications"
            title={__('Notifications')}
        >
            <PreferencesItem>
                <DeviceNotificationsSwitch />
            </PreferencesItem>
        </PreferencesSection>
    );
}
