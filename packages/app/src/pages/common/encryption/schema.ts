import { zE2EePostDeviceInput } from '@busypeople/server/zod/zod.gen';

import * as z from 'zod';

/** The name a device is listed under. */
export const deviceNameSchema = z.object({
    name: zE2EePostDeviceInput.shape.name.trim().min(1),
});

export type DeviceNameValues = z.infer<typeof deviceNameSchema>;

/**
 * A name for this browser, from its user agent ("Firefox on macOS"), for
 * the user to keep or change.
 */
export { browserName as defaultDeviceName } from '@busypeople/lib/strings/user-agent';

/** Digits in groups, easier to read aloud and compare. */
export function groupDigits(digits: string, size: number): string {
    return (digits.match(new RegExp(`.{1,${size}}`, 'g')) ?? []).join(' ');
}
