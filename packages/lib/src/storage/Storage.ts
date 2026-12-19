import { isNull, isUndefined } from '@busypeople/lib/assertions/empty';
import { getLogger } from '@busypeople/lib/logger/get';
import MemoryStorage from '@busypeople/lib/storage/MemoryStorage';
import type { IStorer } from '@busypeople/lib/storage/storer';
import { slugify } from '@busypeople/lib/strings/slug';

import { Logger } from 'tslog';

interface IStorageValue {
    expiration?: number;
    strValue: string;
}

/**
 * The key a storage driver keeps a value under in its storer:
 * `busypeople-<name>-<key>`, slugified.
 *
 * @param key - The key, as the app names it.
 * @param name - The driver's name, if any.
 */
export function storageKey(key: string, name?: string): string {
    if (key.trim() === '') {
        throw new Error('Storage key cannot be empty');
    }

    const parts = ['busypeople'];
    if (name) {
        parts.push(slugify(name));
    }
    parts.push(slugify(key));
    return parts.join('-');
}

/**
 * Storage driver.
 */
export default class Storage {
    private readonly logger: Logger<unknown>;
    private readonly name?: string;
    private readonly sessionStore: MemoryStorage = new MemoryStorage();
    private readonly store: IStorer;

    /**
     * Creates a new storage driver.
     * @param store - Local storage implementation.
     */
    constructor(store: IStorer, logger?: Logger<unknown>, name?: string) {
        this.store = store;
        this.name = name;
        this.logger = getLogger('@busypeople/lib/storage/Storage', logger);
    }

    /**
     * Clears the storage.
     * Note: This may clear all keys in the both storages, not just those managed by this instance.
     */
    clear(): void {
        this.logger.debug('Clearing all storages.');
        this.store.clear();
        this.sessionStore.clear();
    }

    /**
     * Deletes a key from the storage.
     * @param key - Key to delete.
     * @param session - If true, deletes from session storage.
     */
    delete(key: string, session?: boolean): void {
        this.logger.trace(
            `Deleting key "${key}" from ${session ? 'session' : 'local'} storage.`,
        );
        if (session) {
            this.sessionStore.delete(this.key(key));
            return;
        }
        this.store.delete(this.key(key));
    }

    /**
     * Checks if a key exists in the storage.
     * @param key - Key to check.
     * @param session - If true, checks in session storage.
     * @returns True if the key exists, false otherwise.
     */
    exists(key: string, session?: boolean): boolean {
        return !isUndefined(this.readStrValue(key, session));
    }

    /**
     * Gets a value from the storage.
     * @param key - Key to get.
     * @param session - If true, gets from session storage.
     * @returns The value associated with the key, or undefined if not found.
     */
    get<P>(key: string, session?: boolean): P | undefined {
        const strValue = this.readStrValue(key, session);
        if (isUndefined(strValue)) {
            return undefined;
        }
        return JSON.parse(strValue) as P;
    }

    /**
     * Gets a value from the storage or default value if not set.
     * @param key          - Key to get.
     * @param defaultValue - Default value if not set.
     * @param session      - If true, gets from session storage.
     * @returns The value associated with the key, or undefined if not found.
     */
    getOrDefault<P>(key: string, defaultValue: P, session?: boolean): P {
        const val = this.get<P>(key, session);
        if (isUndefined(val)) {
            return defaultValue;
        }
        return val;
    }

    /**
     * Sets a value in the storage.
     * @param key - Key to set.
     * @param value - Value to associate with the key.
     * @param ttl - Value time to live, in seconds.
     * @param session - If true, sets in session storage.
     */
    set(
        key: string,
        value: unknown,
        ttl: number | null,
        session?: boolean,
    ): void {
        this.logger.trace(
            `Setting key "${key}" into ${session ? 'session' : 'local'} storage.`,
            { ttl },
        );

        let expiration: number | undefined;
        if (!isNull(ttl)) {
            expiration = Date.now() + ttl * 1000;
        }

        let strValue: string;
        try {
            strValue = JSON.stringify(value);
        } catch (e) {
            this.logger.error(`Error stringifying value for key "${key}":`, e);
            throw e;
        }

        if (session) {
            this.sessionStore.set(
                this.key(key),
                JSON.stringify({ expiration, strValue }),
            );
            return;
        }
        this.store.set(this.key(key), JSON.stringify({ expiration, strValue }));
    }

    private key(key: string): string {
        return storageKey(key, this.name);
    }

    private readStrValue(key: string, session?: boolean): string | undefined {
        let strValue: string | undefined;
        if (session) {
            strValue = this.sessionStore.get(this.key(key));
        } else {
            strValue = this.store.get(this.key(key));
        }
        if (isUndefined(strValue)) {
            return undefined;
        }
        let value: IStorageValue;
        try {
            value = JSON.parse(strValue);
            if (
                typeof value !== 'object' ||
                value === null ||
                !('strValue' in value)
            ) {
                throw new Error('Invalid storage value format');
            }
            if (typeof value.strValue !== 'string') {
                throw new Error('Storage value must be a string');
            }
            if (value.expiration && typeof value.expiration !== 'number') {
                throw new Error('Expiration must be a number');
            }
        } catch (e) {
            this.logger.error(
                `Error parsing storage value for key "${key}":`,
                e,
            );
            throw new Error('Invalid storage value', {
                cause: e,
            });
        }
        if (value.expiration && value.expiration <= Date.now()) {
            this.logger.debug(`Storage value for key "${key}" has expired.`);
            this.delete(key, session);
            return undefined;
        }
        return value.strValue;
    }
}
