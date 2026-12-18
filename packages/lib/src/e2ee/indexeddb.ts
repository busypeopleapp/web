import {
    type ISecretsBackend,
    newWrappingKey,
    sealedBackend,
} from '@busypeople/lib/e2ee/secrets';

const DATABASE = 'busypeople-e2ee';
const KEYS = 'keys';
const SECRETS = 'secrets';
const WRAPPING_KEY = 'wrapping';

let database: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
    database ??= new Promise((resolve, reject) => {
        const request = indexedDB.open(DATABASE, 1);
        request.onupgradeneeded = () => {
            request.result.createObjectStore(KEYS);
            request.result.createObjectStore(SECRETS);
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => {
            database = null;
            reject(request.error ?? new Error('IndexedDB unavailable'));
        };
    });
    return database;
}

// One request on a store, as a promise.
async function run<T>(
    store: string,
    mode: IDBTransactionMode,
    action: (s: IDBObjectStore) => IDBRequest,
): Promise<T> {
    const db = await open();
    return new Promise<T>((resolve, reject) => {
        const request = action(db.transaction(store, mode).objectStore(store));
        request.onsuccess = () => resolve(request.result as T);
        request.onerror = () => reject(request.error ?? new Error('IndexedDB'));
    });
}

const backend: ISecretsBackend = {
    get: (key) =>
        run<Uint8Array | undefined>(SECRETS, 'readonly', (s) => s.get(key)),
    put: (key, value) =>
        run<void>(SECRETS, 'readwrite', (s) => s.put(value, key)),
    remove: (key) => run<void>(SECRETS, 'readwrite', (s) => s.delete(key)),
};

// The wrapping key, made once per browser profile and origin: a
// non-extractable CryptoKey, kept as is by IndexedDB (its bytes never reach
// the page).
async function wrappingKey(): Promise<CryptoKey> {
    const kept = await run<CryptoKey | undefined>(KEYS, 'readonly', (s) =>
        s.get(WRAPPING_KEY),
    );
    if (kept) return kept;
    const key = await newWrappingKey();
    await run<void>(KEYS, 'readwrite', (s) => s.put(key, WRAPPING_KEY));
    return key;
}

/**
 * This origin's store of encrypted records: IndexedDB, every record
 * encrypted with a key the page can use but not read.
 */
export async function indexedDbBackend(): Promise<ISecretsBackend> {
    return sealedBackend(backend, await wrappingKey());
}
