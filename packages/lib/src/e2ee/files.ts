import { concatBytes, fromBase64, toBase64 } from '@busypeople/lib/e2ee/bytes';

import { gcm } from '@noble/ciphers/aes.js';

const NONCE_LENGTH = 12;

/** The name and type every encrypted file is registered under. */
export const ENCRYPTED_FILE = {
    mimeType: 'application/octet-stream',
    name: 'encrypted',
} as const;

/**
 * What the readers of a private chat learn about one of its files, inside
 * the message's ciphertext: what the server must not see, and the key.
 */
export interface IPrivateFile {
    height?: number;
    /** The file's registered id (its encrypted bytes on the server). */
    id: string;
    /** Its key, base64 (AES-256-GCM, a new one per file). */
    key: string;
    mimeType: string;
    name: string;
    /** Its size before encryption. */
    size: number;
    width?: number;
}

/**
 * Encrypts a file's bytes with a key of its own (AES-256-GCM, the nonce
 * first): what is uploaded, and the key that goes in the message.
 */
export function encryptFile(bytes: Uint8Array): {
    key: string;
    sealed: Uint8Array<ArrayBuffer>;
} {
    const key = crypto.getRandomValues(new Uint8Array(32));
    const nonce = crypto.getRandomValues(new Uint8Array(NONCE_LENGTH));
    const sealed = concatBytes(nonce, gcm(key, nonce).encrypt(bytes));
    return {
        key: toBase64(key),
        sealed: new Uint8Array(sealed),
    };
}

/** Decrypts a file downloaded from a private chat; throws if tampered with. */
export function decryptFile(
    sealed: Uint8Array,
    key: string,
): Uint8Array<ArrayBuffer> {
    const plain = gcm(fromBase64(key), sealed.slice(0, NONCE_LENGTH)).decrypt(
        sealed.slice(NONCE_LENGTH),
    );
    return new Uint8Array(plain);
}
