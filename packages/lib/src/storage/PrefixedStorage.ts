import type { IStorer } from '@busypeople/lib/storage/storer';

/**
 * A part of another storage, under its own prefix: what is kept in it and
 * what the rest of the app keeps never mix, even with the same keys.
 */
export default class PrefixedStorage implements IStorer {
    private readonly keys: () => string[];
    private readonly prefix: string;
    private readonly storer: IStorer;

    /**
     * @param storer - Where it is really kept.
     * @param prefix - Put before every key.
     * @param keys - The keys there now, to clear only those of the prefix.
     */
    constructor(storer: IStorer, prefix: string, keys: () => string[]) {
        this.storer = storer;
        this.prefix = prefix;
        this.keys = keys;
    }

    clear(): void {
        for (const key of this.keys()) {
            if (key.startsWith(this.prefix)) this.storer.delete(key);
        }
    }

    delete(key: string): void {
        this.storer.delete(this.prefix + key);
    }

    exists(key: string): boolean {
        return this.storer.exists(this.prefix + key);
    }

    get(key: string): string | undefined {
        return this.storer.get(this.prefix + key);
    }

    set(key: string, value: string): void {
        this.storer.set(this.prefix + key, value);
    }
}
