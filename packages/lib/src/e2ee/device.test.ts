import { fromBase64 } from '@busypeople/lib/e2ee/bytes';
import { newKeyPackages } from '@busypeople/lib/e2ee/device';
import {
    newSigningKeyPair,
    readDeviceCredential,
} from '@busypeople/lib/e2ee/identity';

import { decodeMlsMessage } from 'ts-mls';
import { describe, it } from 'vitest';

const USER = '01900000-0000-7000-8000-0000000000a1';

describe('device key packages', () => {
    it('makes key packages carrying the device credential', async ({
        expect,
    }) => {
        const device = newSigningKeyPair();
        const packages = await newKeyPackages(USER, device, 2);
        expect(packages).toHaveLength(2);
        expect(packages[0].encoded).not.toBe(packages[1].encoded);
        const decoded = decodeMlsMessage(
            fromBase64(packages[0].encoded),
            0,
        )?.[0];
        expect(decoded?.wireformat).toBe('mls_key_package');
        if (decoded?.wireformat !== 'mls_key_package') return;
        const leaf = decoded.keyPackage.leafNode;
        // Signed with the device's key, naming the user and that key.
        expect(leaf.signaturePublicKey).toEqual(device.publicKey);
        expect(leaf.credential.credentialType).toBe('basic');
        if (leaf.credential.credentialType !== 'basic') return;
        expect(readDeviceCredential(leaf.credential.identity)).toEqual({
            devicePublicKey: device.publicKey,
            userId: USER,
        });
    });
});
