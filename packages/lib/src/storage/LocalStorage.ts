import { isNull, isNullOrUndefined } from '@busypeople/lib/assertions/empty';
import type { IStorer } from '@busypeople/lib/storage/storer';

/**
 * LocalStorageStorer provides a storer for DOM local storage.
 */
export default class LocalStorageStorer implements IStorer {
    private readonly keyCallbacks: Array<(_: string) => void> = [];

    constructor() {
        if (!LocalStorageStorer.isSupported()) {
            throw new Error(
                'LocalStorage is not available in this environment.',
            );
        }
    }
    /**
     * Checks if localStorage is supported in the current environment.
     */
    static isSupported(): boolean {
        if (
            typeof window === 'undefined' ||
            typeof window.localStorage === 'undefined'
        ) {
            return false;
        }
        try {
            const testKey = '__test_key__';
            window.localStorage.setItem(testKey, 'test');
            window.localStorage.removeItem(testKey);
            return true;
        } catch {
            return false;
        }
    }
    clear(): void {
        localStorage.clear();
    }
    delete(key: string): void {
        localStorage.removeItem(key);
    }
    exists(key: string): boolean {
        return !isNullOrUndefined(this.get(key));
    }
    get(key: string): string | undefined {
        const value = localStorage.getItem(key);
        return isNull(value) ? undefined : value;
    }
    set(key: string, value: string): void {
        localStorage.setItem(key, value);
    }
}
