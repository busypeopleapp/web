import { toBase64 } from '@busypeople/lib/e2ee/bytes';
import {
    deviceCredential,
    isDeviceTrusted,
    newSigningKeyPair,
    readDeviceCredential,
    sign,
} from '@busypeople/lib/e2ee/identity';

import { describe, it } from 'vitest';

const USER = '01900000-0000-7000-8000-0000000000a1';
const OTHER = '01900000-0000-7000-8000-0000000000b1';

describe('identity', () => {
    it('reads back a device credential', ({ expect }) => {
        const device = newSigningKeyPair();
        const credential = deviceCredential(USER, device.publicKey);
        expect(readDeviceCredential(credential)).toEqual({
            devicePublicKey: device.publicKey,
            userId: USER,
        });
        expect(readDeviceCredential(credential.slice(1))).toBeNull();
    });

    it('trusts only devices signed by their user', ({ expect }) => {
        const user = newSigningKeyPair();
        const intruder = newSigningKeyPair();
        const credential = deviceCredential(
            USER,
            newSigningKeyPair().publicKey,
        );
        const device = {
            credential: toBase64(credential),
            signature: toBase64(sign(credential, user.secretKey)),
            user: USER,
        };
        expect(isDeviceTrusted(device, user.publicKey)).toBe(true);
        // Signed by someone else.
        expect(
            isDeviceTrusted(
                {
                    ...device,
                    signature: toBase64(sign(credential, intruder.secretKey)),
                },
                user.publicKey,
            ),
        ).toBe(false);
        // Listed under another user.
        expect(
            isDeviceTrusted({ ...device, user: OTHER }, user.publicKey),
        ).toBe(false);
        expect(
            isDeviceTrusted(
                { ...device, signature: 'garbage' },
                user.publicKey,
            ),
        ).toBe(false);
    });
});
