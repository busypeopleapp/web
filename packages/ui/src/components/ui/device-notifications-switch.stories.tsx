import type { DevicePermission } from '@busypeople/lib/notifications/device';
import {
    DeviceNotificationsSwitch,
    type IDeviceNotificationsBrowser,
} from '@busypeople/ui/components/device-notifications-switch';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor } from 'storybook/test';

/** A browser whose permission starts as given; the user answers `answer`. */
function browser(
    start: DevicePermission,
    answer: NotificationPermission = 'granted',
): IDeviceNotificationsBrowser & { values: Map<string, string> } {
    let permission = start;
    const values = new Map<string, string>();
    return {
        permission: () => permission,
        request: fn(async () => {
            permission = answer;
            return answer;
        }),
        store: {
            getItem: (key) => values.get(key) ?? null,
            removeItem: (key) => void values.delete(key),
            setItem: (key, value) => void values.set(key, value),
        },
        values,
    };
}

const meta: Meta<typeof DeviceNotificationsSwitch> = {
    component: DeviceNotificationsSwitch,
    title: 'UI/DeviceNotificationsSwitch',
};

export default meta;
type Story = StoryObj<typeof DeviceNotificationsSwitch>;

/**
 * Off until turned on: only then does the browser ask for its permission,
 * never on load. Turned off, it stays off on this device.
 */
export const AsksWhenTurnedOn: Story = {
    args: { browser: browser('default') },
    play: async ({ args, canvas }) => {
        const toggle = canvas.getByRole('switch', {
            name: 'Show notifications on this device',
        });
        await expect(toggle).not.toBeChecked();
        await expect(args.browser!.request).not.toHaveBeenCalled();

        await userEvent.click(toggle);
        await expect(args.browser!.request).toHaveBeenCalledTimes(1);
        await waitFor(() => expect(toggle).toBeChecked());

        await userEvent.click(toggle);
        await waitFor(() => expect(toggle).not.toBeChecked());
        await expect(
            args.browser!.store.getItem('busypeople:device-notifications'),
        ).toBe('off');
        // Allowed already: not asked again.
        await userEvent.click(toggle);
        await waitFor(() => expect(toggle).toBeChecked());
        await expect(args.browser!.request).toHaveBeenCalledTimes(1);
    },
};

/** The user refuses: the switch stays off, and says where to allow them. */
export const Refused: Story = {
    args: { browser: browser('default', 'denied') },
    play: async ({ canvas }) => {
        const toggle = canvas.getByRole('switch', {
            name: 'Show notifications on this device',
        });
        await userEvent.click(toggle);
        await waitFor(() => expect(toggle).toBeDisabled());
        await expect(toggle).not.toBeChecked();
        await expect(
            canvas.getByText(/allow them in its site settings/),
        ).toBeVisible();
    },
};

/** A browser without notifications: nothing to turn on. */
export const Unsupported: Story = {
    args: { browser: browser('unsupported') },
    play: async ({ canvasElement }) => {
        await expect(canvasElement).toBeEmptyDOMElement();
    },
};
