import {
    bytesToUuid,
    concatBytes,
    equalBytes,
    fromBase64,
    uuidToBytes,
} from '@busypeople/lib/e2ee/bytes';

import { ed25519 } from '@noble/curves/ed25519.js';

/** A signing key pair: Ed25519, 32-byte secret and public keys. */
export interface ISigningKeyPair {
    publicKey: Uint8Array;
    secretKey: Uint8Array;
}

/**
 * What starts a device credential: its format and version. Clients must
 * build and read credentials exactly this way.
 */
const CREDENTIAL_PREFIX = new TextEncoder().encode('BP-MLS-1');
const CREDENTIAL_LENGTH = CREDENTIAL_PREFIX.length + 16 + 32;

/** A new Ed25519 key pair (a user's identity, or a device's MLS key). */
export function newSigningKeyPair(): ISigningKeyPair {
    const secretKey = ed25519.utils.randomSecretKey();
    return { publicKey: ed25519.getPublicKey(secretKey), secretKey };
}

/** The key pair of an Ed25519 secret key. */
export function signingKeyPairOf(secretKey: Uint8Array): ISigningKeyPair {
    return { publicKey: ed25519.getPublicKey(secretKey), secretKey };
}

export function sign(message: Uint8Array, secretKey: Uint8Array): Uint8Array {
    return ed25519.sign(message, secretKey);
}

export function verify(
    signature: Uint8Array,
    message: Uint8Array,
    publicKey: Uint8Array,
): boolean {
    try {
        return ed25519.verify(signature, message, publicKey);
    } catch {
        return false;
    }
}

/**
 * A device's MLS credential (the identity of its basic credential):
 * `BP-MLS-1`, the user's id (16 bytes), then the device's MLS signature
 * public key (32 bytes). The user's signing key signs it, so others know
 * the device is theirs.
 */
export function deviceCredential(
    userId: string,
    devicePublicKey: Uint8Array,
): Uint8Array {
    return concatBytes(CREDENTIAL_PREFIX, uuidToBytes(userId), devicePublicKey);
}

/** A device credential's user and MLS signature key; `null` if malformed. */
export function readDeviceCredential(
    credential: Uint8Array,
): { devicePublicKey: Uint8Array; userId: string } | null {
    if (credential.length !== CREDENTIAL_LENGTH) return null;
    if (
        !equalBytes(
            credential.slice(0, CREDENTIAL_PREFIX.length),
            CREDENTIAL_PREFIX,
        )
    ) {
        return null;
    }
    const at = CREDENTIAL_PREFIX.length;
    return {
        devicePublicKey: credential.slice(at + 16),
        userId: bytesToUuid(credential.slice(at, at + 16)),
    };
}

/**
 * Whether a device, as the server lists it, really is its user's: its
 * credential is well formed, names that user, and is signed by their
 * signing key. A device failing this must be ignored: that's what stops
 * the server slipping one in.
 */
export function isDeviceTrusted(
    device: { credential: string; signature: string; user: string },
    signingKey: Uint8Array,
): boolean {
    let credential: Uint8Array;
    let signature: Uint8Array;
    try {
        credential = fromBase64(device.credential);
        signature = fromBase64(device.signature);
    } catch {
        return false;
    }
    const read = readDeviceCredential(credential);
    return (
        !!read &&
        read.userId === device.user &&
        verify(signature, credential, signingKey)
    );
}
