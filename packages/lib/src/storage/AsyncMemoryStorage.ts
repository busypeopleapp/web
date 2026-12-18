import type { IAsyncStorer } from '@busypeople/lib/storage/asyncStorer';

/**
 * AsyncMemoryStorage provides an asynchronous storer that keeps data in
 * memory: where IndexedDB is missing, and in tests.
 */
export default class AsyncMemoryStorage implements IAsyncStorer {
    private readonly data: Map<string, unknown> = new Map();

    async clear(): Promise<void> {
        this.data.clear();
    }
    async delete(key: string): Promise<void> {
        this.data.delete(key);
    }
    async get(key: string): Promise<unknown> {
        return this.data.get(key);
    }
    async set(key: string, value: unknown): Promise<void> {
        this.data.set(key, value);
    }
}
