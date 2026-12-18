import type { IAsyncStorer } from '@busypeople/lib/storage/asyncStorer';

/** The database the app's records are kept in. */
const DATABASE = 'busypeople';
/** Its one store, of records by key. */
const STORE = 'records';

/**
 * IndexedDBStorer provides an asynchronous storer for this browser's
 * IndexedDB: one database, one store of records by key.
 */
export default class IndexedDBStorer implements IAsyncStorer {
    private database: null | Promise<IDBDatabase> = null;

    constructor() {
        if (!IndexedDBStorer.isSupported()) {
            throw new Error('IndexedDB is not available in this environment.');
        }
    }

    /**
     * Checks if IndexedDB is supported in the current environment.
     */
    static isSupported(): boolean {
        return (
            typeof window !== 'undefined' &&
            typeof window.indexedDB !== 'undefined'
        );
    }

    async clear(): Promise<void> {
        await this.run('readwrite', (store) => store.clear());
    }
    async delete(key: string): Promise<void> {
        await this.run('readwrite', (store) => store.delete(key));
    }
    get(key: string): Promise<unknown> {
        return this.run('readonly', (store) => store.get(key));
    }
    async set(key: string, value: unknown): Promise<void> {
        await this.run('readwrite', (store) => store.put(value, key));
    }

    private open(): Promise<IDBDatabase> {
        this.database ??= new Promise((resolve, reject) => {
            const request = indexedDB.open(DATABASE, 1);
            request.onupgradeneeded = () => {
                request.result.createObjectStore(STORE);
            };
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => {
                this.database = null;
                reject(request.error ?? new Error('IndexedDB unavailable'));
            };
        });
        return this.database;
    }

    /** One request on the store, as a promise. */
    private async run(
        mode: IDBTransactionMode,
        action: (store: IDBObjectStore) => IDBRequest,
    ): Promise<unknown> {
        const db = await this.open();
        return new Promise((resolve, reject) => {
            const request = action(
                db.transaction(STORE, mode).objectStore(STORE),
            );
            request.onsuccess = () => resolve(request.result);
            request.onerror = () =>
                reject(request.error ?? new Error('IndexedDB request failed'));
        });
    }
}
