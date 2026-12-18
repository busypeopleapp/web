import { toBase64 } from '@busypeople/lib/e2ee/bytes';
import {
    deviceCredential,
    type ISigningKeyPair,
} from '@busypeople/lib/e2ee/identity';

import {
    type CiphersuiteImpl,
    defaultCapabilities,
    defaultLifetime,
    encodeMlsMessage,
    generateKeyPackageWithKey,
    getCiphersuiteFromName,
    getCiphersuiteImpl,
    type PrivateKeyPackage,
} from 'ts-mls';

/** The cipher suite every client uses (§9 of the chats contract). */
const CIPHER_SUITE = 'MLS_128_DHKEMX25519_AES128GCM_SHA256_Ed25519';

/** One-time key packages a device keeps up to on the server. */
export const KEY_PACKAGES_TARGET = 100;
/** Below this many left, a device uploads more. */
export const KEY_PACKAGES_LOW = 30;

let suite: Promise<CiphersuiteImpl> | null = null;

/** The cipher suite's implementation (loaded once). */
export function cipherSuite(): Promise<CiphersuiteImpl> {
    suite ??= getCiphersuiteImpl(getCiphersuiteFromName(CIPHER_SUITE));
    return suite;
}

/** A key package: its encoded public part to upload, its private part to keep. */
export interface IKeyPackage {
    /** The MLS message (key package wire format), base64, as uploaded. */
    encoded: string;
    private: PrivateKeyPackage;
}

/**
 * New key packages for a device: its basic credential is the device
 * credential (the user and the device's MLS key), every package signed with
 * the device's MLS signature key, so peers check them against the device
 * the user signed.
 */
export async function newKeyPackages(
    userId: string,
    device: ISigningKeyPair,
    count: number,
): Promise<IKeyPackage[]> {
    const cs = await cipherSuite();
    const credential = {
        credentialType: 'basic' as const,
        identity: deviceCredential(userId, device.publicKey),
    };
    const packages: IKeyPackage[] = [];
    for (let i = 0; i < count; i++) {
        const { privatePackage, publicPackage } =
            await generateKeyPackageWithKey(
                credential,
                defaultCapabilities(),
                defaultLifetime,
                [],
                { publicKey: device.publicKey, signKey: device.secretKey },
                cs,
            );
        packages.push({
            encoded: toBase64(
                encodeMlsMessage({
                    keyPackage: publicPackage,
                    version: 'mls10',
                    wireformat: 'mls_key_package',
                }),
            ),
            private: privatePackage,
        });
    }
    return packages;
}
