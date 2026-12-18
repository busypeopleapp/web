import { isNull, isUndefined } from '@busypeople/lib/assertions/empty';
import { getLogger } from '@busypeople/lib/logger/get';
import type { IAsyncStorer } from '@busypeople/lib/storage/asyncStorer';
import { slugify } from '@busypeople/lib/strings/slug';

import { Logger } from 'tslog';

/** A record as kept: its value, and when it expires. */
interface IAsyncStorageRecord {
    expiration?: number;
    value: unknown;
}

const isRecord = (value: unknown): value is IAsyncStorageRecord =>
    typeof value === 'object' &&
    value !== null &&
    'value' in value &&
    (!('expiration' in value) ||
        isUndefined(value.expiration) ||
        typeof value.expiration === 'number');

/**
 * Asynchronous storage driver (IndexedDB), the counterpart of `Storage`:
 * the same prefixed keys and time to live, for values kept as they are
 * (arrays, objects, dates…) rather than as JSON strings.
 */
export default class AsyncStorage {
    private readonly logger: Logger<unknown>;
    private readonly name?: string;
    private readonly store: IAsyncStorer;

    /**
     * Creates a new asynchronous storage driver.
     * @param store - Asynchronous store implementation.
     */
    constructor(store: IAsyncStorer, logger?: Logger<unknown>, name?: string) {
        this.store = store;
        this.name = name;
        this.logger = getLogger('@busypeople/lib/storage/AsyncStorage', logger);
    }

    /**
     * Clears the storage.
     * Note: This clears every key of the store, not just this instance's.
     */
    async clear(): Promise<void> {
        this.logger.debug('Clearing the storage.');
        await this.store.clear();
    }

    /**
     * Deletes a key from the storage.
     * @param key - Key to delete.
     */
    async delete(key: string): Promise<void> {
        this.logger.trace(`Deleting key "${key}".`);
        await this.store.delete(this.key(key));
    }

    /**
     * Checks if a key exists in the storage.
     * @param key - Key to check.
     * @returns True if the key exists, false otherwise.
     */
    async exists(key: string): Promise<boolean> {
        return !isUndefined(await this.read(key));
    }

    /**
     * Gets a value from the storage.
     * @param key - Key to get.
     * @returns The value associated with the key, or undefined if not found.
     */
    async get<P>(key: string): Promise<P | undefined> {
        return (await this.read(key)) as P | undefined;
    }

    /**
     * Gets a value from the storage or default value if not set.
     * @param key          - Key to get.
     * @param defaultValue - Default value if not set.
     * @returns The value associated with the key, or the default value.
     */
    async getOrDefault<P>(key: string, defaultValue: P): Promise<P> {
        const value = await this.get<P>(key);
        return isUndefined(value) ? defaultValue : value;
    }

    /**
     * Sets a value in the storage.
     * @param key - Key to set.
     * @param value - Value to associate with the key.
     * @param ttl - Value time to live, in seconds; null: forever.
     */
    async set(key: string, value: unknown, ttl: number | null): Promise<void> {
        this.logger.trace(`Setting key "${key}".`, { ttl });
        const record: IAsyncStorageRecord = { value };
        if (!isNull(ttl)) record.expiration = Date.now() + ttl * 1000;
        await this.store.set(this.key(key), record);
    }

    private key(key: string): string {
        if (key.trim() === '') {
            throw new Error('Storage key cannot be empty');
        }
        const parts = ['busypeople'];
        if (this.name) {
            parts.push(slugify(this.name));
        }
        parts.push(slugify(key));
        return parts.join('-');
    }

    private async read(key: string): Promise<unknown> {
        const record = await this.store.get(this.key(key));
        if (isUndefined(record)) return undefined;
        if (!isRecord(record)) {
            this.logger.error(`Invalid storage record for key "${key}".`);
            throw new Error('Invalid storage value');
        }
        if (record.expiration && record.expiration <= Date.now()) {
            this.logger.debug(`Storage value for key "${key}" has expired.`);
            await this.delete(key);
            return undefined;
        }
        return record.value;
    }
}
