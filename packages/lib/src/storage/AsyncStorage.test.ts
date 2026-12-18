import AsyncMemoryStorage from '@busypeople/lib/storage/AsyncMemoryStorage';
import AsyncNoStorage from '@busypeople/lib/storage/AsyncNoStorage';
import AsyncStorage from '@busypeople/lib/storage/AsyncStorage';

import { afterEach, describe, it, vi } from 'vitest';

describe('@busypeople/lib/storage/AsyncStorage', () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    it('keeps values as they are, arrays and objects included', async ({
        expect,
    }) => {
        const storage = new AsyncStorage(new AsyncMemoryStorage());
        await storage.set('tree', ['a', 'b'], null);
        await storage.set('state', { open: true }, null);
        expect(await storage.get('tree')).toEqual(['a', 'b']);
        expect(await storage.get('state')).toEqual({ open: true });
    });

    it('answers undefined, or the default, for a missing key', async ({
        expect,
    }) => {
        const storage = new AsyncStorage(new AsyncMemoryStorage());
        expect(await storage.get('missing')).toBeUndefined();
        expect(await storage.exists('missing')).toBe(false);
        expect(await storage.getOrDefault('missing', [])).toEqual([]);
    });

    it('deletes a key', async ({ expect }) => {
        const storage = new AsyncStorage(new AsyncMemoryStorage());
        await storage.set('key', 1, null);
        await storage.delete('key');
        expect(await storage.exists('key')).toBe(false);
    });

    it('forgets a value once its time to live is over', async ({ expect }) => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
        const store = new AsyncMemoryStorage();
        const storage = new AsyncStorage(store);
        await storage.set('key', 'value', 60);
        expect(await storage.get('key')).toBe('value');

        vi.setSystemTime(new Date('2026-01-01T00:01:01Z'));
        expect(await storage.get('key')).toBeUndefined();
        // Removed from the store, too.
        expect(await store.get('busypeople-key')).toBeUndefined();
    });

    it('prefixes keys with the app, and its name if any', async ({
        expect,
    }) => {
        const store = new AsyncMemoryStorage();
        await new AsyncStorage(store, undefined, 'Docs').set('Tree', 1, null);
        expect(await store.get('busypeople-docs-tree')).toEqual({ value: 1 });
    });

    it('refuses an empty key', async ({ expect }) => {
        const storage = new AsyncStorage(new AsyncMemoryStorage());
        await expect(storage.set(' ', 1, null)).rejects.toThrow(
            'Storage key cannot be empty',
        );
    });

    it('refuses a record it did not write', async ({ expect }) => {
        const store = new AsyncMemoryStorage();
        await store.set('busypeople-key', 'raw');
        await expect(new AsyncStorage(store).get('key')).rejects.toThrow(
            'Invalid storage value',
        );
    });

    it('keeps nothing without a store', async ({ expect }) => {
        const storage = new AsyncStorage(new AsyncNoStorage());
        await storage.set('key', 1, null);
        expect(await storage.get('key')).toBeUndefined();
    });
});
