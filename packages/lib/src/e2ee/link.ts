import {
    bytesToUuid,
    concatBytes,
    fromBase64,
    toBase64Url,
    uuidToBytes,
} from '@busypeople/lib/e2ee/bytes';

import { gcm } from '@noble/ciphers/aes.js';
import { randomBytes } from '@noble/ciphers/utils.js';
import { x25519 } from '@noble/curves/ed25519.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';

/** The sealed payload's format, its first byte. */
const SEAL_VERSION = 1;
const INFO = new TextEncoder().encode('busypeople e2ee device link v1');

/** A new device's ephemeral key pair, for a link. */
export interface ILinkKeyPair {
    publicKey: Uint8Array;
    secretKey: Uint8Array;
}

export function newLinkKeyPair(): ILinkKeyPair {
    const secretKey = x25519.utils.randomSecretKey();
    return { publicKey: x25519.getPublicKey(secretKey), secretKey };
}

/**
 * The code a new device shows (as a QR code or text) for an existing one
 * to read: the link's id and its public key, URL-safe base64.
 */
export function linkCode(linkId: string, publicKey: Uint8Array): string {
    return toBase64Url(concatBytes(uuidToBytes(linkId), publicKey));
}

/** A link code's id and key; `null` when it isn't one. */
export function readLinkCode(
    code: string,
): { linkId: string; publicKey: Uint8Array } | null {
    try {
        const bytes = fromBase64(code.trim());
        if (bytes.length !== 48) return null;
        return {
            linkId: bytesToUuid(bytes.slice(0, 16)),
            publicKey: bytes.slice(16),
        };
    } catch {
        return null;
    }
}

/**
 * 12 digits from a link's public key, shown on both devices to compare:
 * they match when no one swapped the key on the way.
 */
export function linkFingerprint(publicKey: Uint8Array): string {
    const hash = sha256(publicKey);
    let value = 0n;
    for (const byte of hash.slice(0, 6)) value = (value << 8n) | BigInt(byte);
    const digits = String(value % 10n ** 12n).padStart(12, '0');
    return digits.match(/.{4}/g)!.join(' ');
}

// The key both sides derive: X25519, then HKDF-SHA256 bound to both keys.
function sealKey(
    shared: Uint8Array,
    senderKey: Uint8Array,
    linkKey: Uint8Array,
): Uint8Array {
    return hkdf(sha256, shared, concatBytes(senderKey, linkKey), INFO, 32);
}

/**
 * Encrypts a payload to a link's public key (an existing device sending
 * the signing key): version, its own ephemeral key, nonce, AES-256-GCM.
 */
export function sealToLink(
    payload: Uint8Array,
    linkPublicKey: Uint8Array,
): Uint8Array {
    const sender = newLinkKeyPair();
    const key = sealKey(
        x25519.getSharedSecret(sender.secretKey, linkPublicKey),
        sender.publicKey,
        linkPublicKey,
    );
    const nonce = randomBytes(12);
    const sealed = gcm(key, nonce).encrypt(payload);
    return concatBytes(
        Uint8Array.of(SEAL_VERSION),
        sender.publicKey,
        nonce,
        sealed,
    );
}

/** Decrypts what an existing device sealed to this link; throws if altered. */
export function openFromLink(
    sealed: Uint8Array,
    link: ILinkKeyPair,
): Uint8Array {
    if (sealed[0] !== SEAL_VERSION || sealed.length < 1 + 32 + 12 + 16) {
        throw new Error('not a sealed link payload');
    }
    const senderKey = sealed.slice(1, 33);
    const nonce = sealed.slice(33, 45);
    const key = sealKey(
        x25519.getSharedSecret(link.secretKey, senderKey),
        senderKey,
        link.publicKey,
    );
    return gcm(key, nonce).decrypt(sealed.slice(45));
}
