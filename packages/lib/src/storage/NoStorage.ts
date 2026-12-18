import type { IStorer } from '@busypeople/lib/storage/storer';

/**
 * NoStorageStorer provides a storer that does nothing.
 */
export default class NoStorageStorer implements IStorer {
    clear(): void {
        return;
    }
    delete(_: string): void {
        return;
    }
    exists(_: string): boolean {
        return false;
    }
    get(_: string): string | undefined {
        return undefined;
    }
    set(_: string, __: string): void {
        return;
    }
}
