import { fromBase64, toBase64 } from '@busypeople/lib/e2ee/bytes';

import type { PrivateKeyPackage } from 'ts-mls';

/** What a device keeps secret for its user (never sent anywhere). */
export interface IDeviceSecrets {
    /** This device, once registered. */
    device?: {
        id: string;
        name: string;
        /** Its MLS signature key pair. */
        publicKey: Uint8Array;
        secretKey: Uint8Array;
    };
    /** The user's signing key, and the identity version it is. */
    identity: { publicKey: Uint8Array; secretKey: Uint8Array; version: number };
    /** Private parts of the key packages uploaded, with their public part. */
    keyPackages: {
        encoded: string;
        /** The last-resort one: may be used again, never forgotten. */
        lastResort?: boolean;
        private: PrivateKeyPackage;
    }[];
    userId: string;
}

/** Where encrypted records live (IndexedDB in browsers, memory in tests). */
export interface ISecretsBackend {
    get(key: string): Promise<Uint8Array | undefined>;
    put(key: string, value: Uint8Array): Promise<void>;
    remove(key: string): Promise<void>;
}

// JSON with byte arrays kept as `{ $b: base64 }`.
function encode(value: unknown): Uint8Array<ArrayBuffer> {
    return new TextEncoder().encode(
        JSON.stringify(value, (_, v: unknown) =>
            v instanceof Uint8Array ? { $b: toBase64(v) } : v,
        ),
    );
}

function decode<T>(bytes: Uint8Array): T {
    return JSON.parse(new TextDecoder().decode(bytes), (_, v: unknown) =>
        v && typeof v === 'object' && '$b' in v && typeof v.$b === 'string'
            ? fromBase64(v.$b)
            : v,
    ) as T;
}

/**
 * A backend that encrypts every record (AES-256-GCM) with a wrapping key
 * the page can use but never read: what's stored is useless copied off the
 * disk without the browser.
 */
export function sealedBackend(
    inner: ISecretsBackend,
    wrappingKey: CryptoKey,
): ISecretsBackend {
    return {
        get: async (key) => {
            const sealed = await inner.get(key);
            if (!sealed) return undefined;
            const plain = await crypto.subtle.decrypt(
                { iv: sealed.slice(0, 12), name: 'AES-GCM' },
                wrappingKey,
                sealed.slice(12),
            );
            return new Uint8Array(plain);
        },
        put: async (key, value) => {
            const iv = crypto.getRandomValues(new Uint8Array(12));
            const sealed = await crypto.subtle.encrypt(
                { iv, name: 'AES-GCM' },
                wrappingKey,
                new Uint8Array(value),
            );
            const record = new Uint8Array(12 + sealed.byteLength);
            record.set(iv);
            record.set(new Uint8Array(sealed), 12);
            await inner.put(key, record);
        },
        remove: (key) => inner.remove(key),
    };
}

/**
 * A user's device secrets and their other records (chat groups…), kept
 * in a backend that encrypts them (`sealedBackend`, or the key vault that
 * does). Records are per user, under `scope` (the server), so accounts and
 * servers never mix.
 */
export class SecretsStore {
    private readonly backend: ISecretsBackend;
    private readonly scope: string;

    constructor(backend: ISecretsBackend, scope: string) {
        this.backend = backend;
        this.scope = scope;
    }

    /** The user's secrets on this device, if any. */
    load(userId: string): Promise<IDeviceSecrets | undefined> {
        return this.read<IDeviceSecrets>(this.key(userId));
    }

    /** Another record of the user (a chat's group…), if kept. */
    loadRecord<T>(userId: string, name: string): Promise<T | undefined> {
        return this.read<T>(this.key(userId, name));
    }

    /** Forgets them (a new identity, or leaving the device). */
    remove(userId: string): Promise<void> {
        return this.backend.remove(this.key(userId));
    }

    removeRecord(userId: string, name: string): Promise<void> {
        return this.backend.remove(this.key(userId, name));
    }

    save(secrets: IDeviceSecrets): Promise<void> {
        return this.backend.put(this.key(secrets.userId), encode(secrets));
    }

    saveRecord(userId: string, name: string, value: unknown): Promise<void> {
        return this.backend.put(this.key(userId, name), encode(value));
    }

    private key(userId: string, name?: string): string {
        return name
            ? `${this.scope}|${userId}|${name}`
            : `${this.scope}|${userId}`;
    }

    private async read<T>(key: string): Promise<T | undefined> {
        const bytes = await this.backend.get(key);
        return bytes ? decode<T>(bytes) : undefined;
    }
}

/** A new wrapping key: AES-256-GCM, usable but not readable by the page. */
export function newWrappingKey(): Promise<CryptoKey> {
    return crypto.subtle.generateKey({ length: 256, name: 'AES-GCM' }, false, [
        'encrypt',
        'decrypt',
    ]);
}
