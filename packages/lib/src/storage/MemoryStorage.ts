import type { IStorer } from '@busypeople/lib/storage/storer';

/**
 * MemoryStorage provides a storer that stores data in memory.
 */
export default class MemoryStorage implements IStorer {
    private readonly data: Map<string, string> = new Map();

    clear(): void {
        this.data.clear();
    }
    delete(key: string): void {
        this.data.delete(key);
    }
    exists(key: string): boolean {
        return this.data.has(key);
    }
    get(key: string): string | undefined {
        return this.data.get(key);
    }
    getData(): Map<string, string> {
        return this.data;
    }
    set(key: string, value: string): void {
        this.data.set(key, value);
    }
}
