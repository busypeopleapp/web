import type { IAsyncStorer } from '@busypeople/lib/storage/asyncStorer';

/**
 * AsyncNoStorage provides an asynchronous storer that keeps nothing.
 */
export default class AsyncNoStorage implements IAsyncStorer {
    async clear(): Promise<void> {
        return;
    }
    async delete(_: string): Promise<void> {
        return;
    }
    async get(_: string): Promise<unknown> {
        return undefined;
    }
    async set(_: string, __: unknown): Promise<void> {
        return;
    }
}
