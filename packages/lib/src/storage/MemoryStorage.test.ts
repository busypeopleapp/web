import MemoryStorage from '@busypeople/lib/storage/MemoryStorage';

import { describe, it } from 'vitest';

describe.concurrent('@busypeople/lib/storage/MemoryStorage', () => {
    describe.concurrent('set() / get()', () => {
        it.concurrent('stores and retrieves a value', ({ expect }) => {
            const store = new MemoryStorage();
            store.set('key', 'value');
            expect(store.get('key')).toBe('value');
        });

        it.concurrent('returns undefined for missing key', ({ expect }) => {
            const store = new MemoryStorage();
            expect(store.get('missing')).to.be.undefined;
        });

        it.concurrent('overwrites existing value', ({ expect }) => {
            const store = new MemoryStorage();
            store.set('key', 'first');
            store.set('key', 'second');
            expect(store.get('key')).toBe('second');
        });
    });

    describe.concurrent('exists()', () => {
        it.concurrent('returns true for existing key', ({ expect }) => {
            const store = new MemoryStorage();
            store.set('key', 'value');
            expect(store.exists('key')).to.be.true;
        });

        it.concurrent('returns false for missing key', ({ expect }) => {
            const store = new MemoryStorage();
            expect(store.exists('missing')).to.be.false;
        });
    });

    describe.concurrent('delete()', () => {
        it.concurrent('removes a key', ({ expect }) => {
            const store = new MemoryStorage();
            store.set('key', 'value');
            store.delete('key');
            expect(store.exists('key')).to.be.false;
            expect(store.get('key')).to.be.undefined;
        });
    });

    describe.concurrent('clear()', () => {
        it.concurrent('removes all keys', ({ expect }) => {
            const store = new MemoryStorage();
            store.set('a', '1');
            store.set('b', '2');
            store.clear();
            expect(store.exists('a')).to.be.false;
            expect(store.exists('b')).to.be.false;
        });
    });

    describe.concurrent('getData()', () => {
        it.concurrent('returns the internal map', ({ expect }) => {
            const store = new MemoryStorage();
            store.set('key', 'value');
            const data = store.getData();
            expect(data).toBeInstanceOf(Map);
            expect(data.get('key')).toBe('value');
        });
    });
});
