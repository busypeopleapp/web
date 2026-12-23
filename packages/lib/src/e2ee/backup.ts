import { concatBytes, fromBase64, toBase64 } from '@busypeople/lib/e2ee/bytes';
import type { IEpoch } from '@busypeople/lib/e2ee/group';

import { gcm } from '@noble/ciphers/aes.js';

const NONCE_LENGTH = 12;
/** Crockford's base32: no I, L, O or U, so nothing reads as another. */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
/** A chunk's plain size at most (the server takes 64 KiB encrypted). */
const CHUNK_MAX_BYTES = 48 * 1024;

/** The method and settings deriving a key from the master password. */
export interface IPasswordParams {
    /** Memory, in KiB. */
    m: number;
    /** Lanes. */
    p: number;
    /** Random salt, base64. */
    salt: string;
    /** Passes. */
    t: number;
}

/** What a backup chunk holds: the identity, or a chat's read keys. */
export type BackupEntry =
    | {
          chat: string;
          /** Read keys and members of epochs, by epoch. */
          epochs: Record<string, IEpoch>;
          t: 'epochs';
      }
    | { secretKey: Uint8Array; t: 'identity'; version: number };

/** A new backup key: AES-256-GCM, only ever seen by the user's devices. */
export function newBackupKey(): Uint8Array<ArrayBuffer> {
    return crypto.getRandomValues(new Uint8Array(32));
}

function seal(key: Uint8Array, plain: Uint8Array): string {
    const nonce = crypto.getRandomValues(new Uint8Array(NONCE_LENGTH));
    return toBase64(concatBytes(nonce, gcm(key, nonce).encrypt(plain)));
}

function open(key: Uint8Array, sealed: string): Uint8Array {
    const bytes = fromBase64(sealed);
    return gcm(key, bytes.slice(0, NONCE_LENGTH)).decrypt(
        bytes.slice(NONCE_LENGTH),
    );
}

/** The backup key, encrypted with a key of the user's (recovery or password). */
export function wrapBackupKey(
    backupKey: Uint8Array,
    with_: Uint8Array,
): string {
    return seal(with_, backupKey);
}

/** The backup key back; throws with the wrong recovery key or password. */
export function unwrapBackupKey(
    wrapped: string,
    with_: Uint8Array,
): Uint8Array<ArrayBuffer> {
    return new Uint8Array(open(with_, wrapped));
}

/**
 * A new recovery key: 32 random bytes, and their text for the user to keep
 * (52 characters of Crockford's base32, in groups of 4).
 */
export function newRecoveryKey(): {
    key: Uint8Array<ArrayBuffer>;
    text: string;
} {
    const key = crypto.getRandomValues(new Uint8Array(32));
    return { key, text: recoveryText(key) };
}

function recoveryText(key: Uint8Array): string {
    let bits = 0;
    let value = 0;
    let out = '';
    for (const byte of key) {
        value = (value << 8) | byte;
        bits += 8;
        while (bits >= 5) {
            out += ALPHABET[(value >>> (bits - 5)) & 31];
            bits -= 5;
        }
    }
    if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
    return (out.match(/.{1,4}/g) ?? []).join('-');
}

/**
 * A recovery key typed back: spaces, dashes and case don't matter, and
 * letters read as digits (O, I, L) are taken as such. `null` if it isn't one.
 */
export function readRecoveryKey(text: string): Uint8Array<ArrayBuffer> | null {
    const clean = text
        .toUpperCase()
        .replace(/[\s-]/g, '')
        .replace(/O/g, '0')
        .replace(/[IL]/g, '1');
    if (clean.length !== 52) return null;
    const key = new Uint8Array(32);
    let bits = 0;
    let value = 0;
    let at = 0;
    for (const char of clean) {
        const digit = ALPHABET.indexOf(char);
        if (digit < 0) return null;
        value = ((value << 5) | digit) & 0xffff;
        bits += 5;
        if (bits >= 8) {
            if (at < 32) key[at++] = (value >>> (bits - 8)) & 0xff;
            bits -= 8;
        }
    }
    return at === 32 ? key : null;
}

/** New settings for the master password: argon2id, OWASP's figures. */
export function newPasswordParams(): IPasswordParams {
    return {
        m: 64 * 1024,
        p: 1,
        salt: toBase64(crypto.getRandomValues(new Uint8Array(16))),
        t: 3,
    };
}

/**
 * The settings as the server keeps them: opaque bytes (base64 in JSON),
 * their content up to the devices (JSON).
 */
export function encodePasswordParams(params: IPasswordParams): string {
    return toBase64(new TextEncoder().encode(JSON.stringify(params)));
}

export function decodePasswordParams(encoded: string): IPasswordParams {
    return JSON.parse(
        new TextDecoder().decode(fromBase64(encoded)),
    ) as IPasswordParams;
}

/** What an argon2id hash is made from. */
export interface IArgon2idInput {
    /** The hash's length, in bytes. */
    length: number;
    /** Memory, in KiB. */
    m: number;
    /** Lanes. */
    p: number;
    /** The password, hashed as its UTF-8 bytes. */
    password: string;
    salt: Uint8Array;
    /** Passes. */
    t: number;
}

/**
 * An argon2id implementation, version 0x13 (RFC 9106), with neither secret
 * nor associated data: the hash's bytes. Any correct one gives the same
 * keys, so a backup made with one opens with another.
 */
export type Argon2id = (input: IArgon2idInput) => Promise<Uint8Array>;

/**
 * The default argon2id: hash-wasm's, in WebAssembly, loaded only when it
 * is used.
 */
const wasmArgon2id: Argon2id = async (input) => {
    const { argon2id } = await import('hash-wasm');
    return argon2id({
        hashLength: input.length,
        iterations: input.t,
        memorySize: input.m,
        outputType: 'binary',
        parallelism: input.p,
        password: input.password,
        salt: input.salt,
    });
};

let argon2id: Argon2id = wasmArgon2id;

/**
 * Replaces the argon2id the master password's key is derived with, once at
 * the app's start: where WebAssembly isn't available (React Native's
 * Hermes), a native one. hash-wasm's is then never loaded.
 *
 * @param implementation - The argon2id to use; none: hash-wasm's again.
 */
export function setArgon2id(implementation?: Argon2id): void {
    argon2id = implementation ?? wasmArgon2id;
}

/**
 * The key the master password gives with these settings (argon2id, see
 * {@link setArgon2id}).
 */
export async function passwordKey(
    password: string,
    params: IPasswordParams,
): Promise<Uint8Array<ArrayBuffer>> {
    const hash = await argon2id({
        length: 32,
        m: params.m,
        p: params.p,
        password,
        salt: fromBase64(params.salt),
        t: params.t,
    });
    return new Uint8Array(hash);
}

/**
 * A password's strength in bits, as the server counts it: its length (in
 * UTF-8 bytes) times log2 of the size of the character classes it uses.
 */
export function passwordEntropyBits(password: string): number {
    let lower = false;
    let upper = false;
    let digit = false;
    let symbol = false;
    for (const char of password) {
        if (/\p{Ll}/u.test(char)) lower = true;
        else if (/\p{Lu}/u.test(char)) upper = true;
        else if (/\p{Nd}/u.test(char)) digit = true;
        else symbol = true;
    }
    const pool =
        (lower ? 26 : 0) +
        (upper ? 26 : 0) +
        (digit ? 10 : 0) +
        (symbol ? 32 : 0);
    if (!pool) return 0;
    return Math.floor(
        new TextEncoder().encode(password).length * Math.log2(pool),
    );
}

// Entries as JSON, bytes in base64.
function encodeEntries(entries: BackupEntry[]): Uint8Array {
    return new TextEncoder().encode(
        JSON.stringify(entries, (_, v: unknown) =>
            v instanceof Uint8Array ? { $b: toBase64(v) } : v,
        ),
    );
}

function decodeEntries(bytes: Uint8Array): BackupEntry[] {
    return JSON.parse(new TextDecoder().decode(bytes), (_, v: unknown) =>
        v && typeof v === 'object' && '$b' in v && typeof v.$b === 'string'
            ? fromBase64(v.$b)
            : v,
    ) as BackupEntry[];
}

/**
 * Entries as chunks to upload: each encrypted with the backup key, small
 * enough for the server; a chat's epochs may span several.
 */
export function sealChunks(
    backupKey: Uint8Array,
    entries: BackupEntry[],
): string[] {
    const chunks: string[] = [];
    let batch: BackupEntry[] = [];
    let size = 0;
    const flush = () => {
        if (!batch.length) return;
        chunks.push(seal(backupKey, encodeEntries(batch)));
        batch = [];
        size = 0;
    };
    for (const entry of splitEntries(entries)) {
        const entrySize = encodeEntries([entry]).length;
        if (size + entrySize > CHUNK_MAX_BYTES) flush();
        batch.push(entry);
        size += entrySize;
    }
    flush();
    return chunks;
}

// A chat with many epochs, in pieces that each fit in a chunk.
function splitEntries(entries: BackupEntry[]): BackupEntry[] {
    const out: BackupEntry[] = [];
    for (const entry of entries) {
        if (entry.t !== 'epochs') {
            out.push(entry);
            continue;
        }
        let piece: Record<string, IEpoch> = {};
        let size = 0;
        for (const [epoch, value] of Object.entries(entry.epochs)) {
            const one = encodeEntries([
                { chat: entry.chat, epochs: { [epoch]: value }, t: 'epochs' },
            ]).length;
            if (size + one > CHUNK_MAX_BYTES && size > 0) {
                out.push({ chat: entry.chat, epochs: piece, t: 'epochs' });
                piece = {};
                size = 0;
            }
            piece[epoch] = value;
            size += one;
        }
        if (size > 0)
            out.push({ chat: entry.chat, epochs: piece, t: 'epochs' });
    }
    return out;
}

/** A chunk's entries; throws if it isn't one of this backup key. */
export function openChunk(backupKey: Uint8Array, chunk: string): BackupEntry[] {
    return decodeEntries(open(backupKey, chunk));
}

/**
 * What a device keeps of the backup (encrypted, with its other secrets):
 * the backup key of a version, and what it has uploaded with it.
 */
export interface IBackupRecord {
    key: Uint8Array;
    /**
     * Whether the read keys in the backup were added to this device: not
     * yet when the backup key just came from another device.
     */
    read?: boolean;
    uploaded: {
        /**
         * Read keys uploaded, by chat (see `epochKey`; numbers: epochs of
         * the first generation, as stored before there were generations).
         */
        chats: Record<string, (number | string)[]>;
        /** The identity version uploaded. */
        identity?: number;
    };
    version: number;
}

/**
 * A backup's chunks read back: the identity of the latest version, and
 * every chat's read keys, merged.
 */
export function mergeEntries(entries: BackupEntry[]): {
    chats: Map<string, Record<string, IEpoch>>;
    identity?: { secretKey: Uint8Array; version: number };
} {
    let identity: { secretKey: Uint8Array; version: number } | undefined;
    const chats = new Map<string, Record<string, IEpoch>>();
    for (const entry of entries) {
        if (entry.t === 'identity') {
            if (!identity || entry.version >= identity.version) {
                identity = {
                    secretKey: entry.secretKey,
                    version: entry.version,
                };
            }
        } else {
            chats.set(entry.chat, {
                ...chats.get(entry.chat),
                ...entry.epochs,
            });
        }
    }
    return { chats, identity };
}
