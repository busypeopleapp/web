import NoStorageStorer from '@busypeople/lib/storage/NoStorage';

import { describe, it } from 'vitest';

describe.concurrent('@busypeople/lib/storage/NoStorage', () => {
    describe.concurrent('get()', () => {
        it.concurrent('always returns undefined', ({ expect }) => {
            const store = new NoStorageStorer();
            store.set('key', 'value');
            expect(store.get('key')).to.be.undefined;
        });
    });

    describe.concurrent('exists()', () => {
        it.concurrent('always returns false', ({ expect }) => {
            const store = new NoStorageStorer();
            store.set('key', 'value');
            expect(store.exists('key')).to.be.false;
        });
    });

    describe.concurrent('clear()', () => {
        it.concurrent('does not throw', ({ expect }) => {
            const store = new NoStorageStorer();
            expect(() => store.clear()).not.toThrow();
        });
    });

    describe.concurrent('delete()', () => {
        it.concurrent('does not throw', ({ expect }) => {
            const store = new NoStorageStorer();
            expect(() => store.delete('key')).not.toThrow();
        });
    });

    describe.concurrent('set()', () => {
        it.concurrent('does not throw', ({ expect }) => {
            const store = new NoStorageStorer();
            expect(() => store.set('key', 'value')).not.toThrow();
        });
    });
});
