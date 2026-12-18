import MemoryStorage from '@busypeople/lib/storage/MemoryStorage';
import Storage from '@busypeople/lib/storage/Storage';

import { describe, it } from 'vitest';

describe.concurrent('@busypeople/lib/storage/Storer', () => {
    describe.concurrent('#constructor', () => {
        it.concurrent(
            'should create a new Storage instance with local storage',
            ({ expect }) => {
                const storage = new Storage(new MemoryStorage());
                expect(storage).toBeDefined();
            },
        );
    });

    describe.concurrent('#set', () => {
        it.concurrent('should set a value in local storage', ({ expect }) => {
            const storer = new MemoryStorage();
            const storage = new Storage(storer);
            storage.set('testKey', 'testValue', null);
            expect(storer.getData().get('busypeople-testkey')).toBe(
                '{"strValue":"\\"testValue\\""}',
            );
        });

        it.concurrent('should set a value in session storage', ({ expect }) => {
            const storage = new Storage(new MemoryStorage());
            storage.set('testKey', 'testValue', null, true);
            expect(storage.get('testKey', true)).toBe('testValue');
        });

        it.concurrent(
            'should set a value in local storage with a ttl',
            ({ expect }) => {
                const storer = new MemoryStorage();
                const storage = new Storage(storer);
                storage.set('testKey', 'testValue', 60);
                expect(storer.getData().get('busypeople-testkey')).to.not.be
                    .undefined;
                const data = JSON.parse(
                    storer.getData().get('busypeople-testkey') || '{}',
                );
                expect(data.strValue).toBe('"testValue"');
                expect(data.expiration).to.be.a('number');
                expect(data.expiration).toBeGreaterThan(Date.now());
            },
        );

        it.concurrent(
            'should throw an error if value can not be serialized to JSON',
            ({ expect }) => {
                const storage = new Storage(new MemoryStorage());
                expect(() => storage.set('testKey', BigInt(42), null)).to.throw(
                    'Do not know how to serialize a BigInt',
                );
                expect(() => storage.set('testKey', BigInt(42), 60)).to.throw(
                    'Do not know how to serialize a BigInt',
                );
                expect(() =>
                    storage.set('testKey', BigInt(42), 60, true),
                ).to.throw('Do not know how to serialize a BigInt');
            },
        );
    });

    describe.concurrent('#get', () => {
        it.concurrent(
            'should get a value from local storage with no expiration',
            ({ expect }) => {
                const storer = new MemoryStorage();
                storer.set(
                    'busypeople-testkey',
                    JSON.stringify({ strValue: '"testValue"' }),
                );
                const storage = new Storage(storer);
                expect(storage.get('testKey')).toBe('testValue');
            },
        );

        it.concurrent(
            'should get a value from local storage with expiration',
            ({ expect }) => {
                const storer = new MemoryStorage();
                storer.set(
                    'busypeople-testkey',
                    JSON.stringify({
                        expiration: Date.now() + 1000,
                        strValue: '"testValue"',
                    }),
                );
                const storage = new Storage(storer);
                expect(storage.get('testKey')).toBe('testValue');
            },
        );
        it.concurrent(
            'should get a value from session storage with no expiration',
            ({ expect }) => {
                const storage = new Storage(new MemoryStorage());
                storage.set('testKey', 'testValue', null, true);
                expect(storage.get('testKey', true)).toBe('testValue');
            },
        );

        it.concurrent(
            'should get a value from session storage with expiration',
            ({ expect }) => {
                const storage = new Storage(new MemoryStorage());
                storage.set('testKey', 'testValue', 1, true);
                expect(storage.get('testKey', true)).toBe('testValue');
            },
        );

        it.concurrent(
            'should return undefined if key is missing in local',
            ({ expect }) => {
                const storage = new Storage(new MemoryStorage());
                expect(storage.get('testKey')).to.be.undefined;
            },
        );

        it.concurrent(
            'should return undefined if key is missing in session',
            ({ expect }) => {
                const storage = new Storage(new MemoryStorage());
                expect(storage.get('testKey', true)).to.be.undefined;
            },
        );

        it.concurrent(
            'should return undefined if key is expired',
            ({ expect }) => {
                const storer = new MemoryStorage();
                storer.set(
                    'busypeople-testkey',
                    JSON.stringify({
                        expiration: Date.now() - 1000,
                        strValue: '"testValue"',
                    }),
                );
                const storage = new Storage(storer);
                expect(storage.get('testKey', true)).to.be.undefined;
            },
        );
    });

    describe.concurrent('#exists', () => {
        it.concurrent('should return true if key exists', ({ expect }) => {
            const storage = new Storage(new MemoryStorage());
            storage.set('testKey', 'testValue', null, false);
            storage.set('testKey2', 'testValue', 1, false);
            storage.set('testKey3', 'testValue', null, true);
            storage.set('testKey4', 'testValue', 1, true);
            expect(storage.exists('testKey')).to.be.true;
            expect(storage.exists('testKey2')).to.be.true;
            expect(storage.exists('testKey3', true)).to.be.true;
            expect(storage.exists('testKey4', true)).to.be.true;
        });

        it.concurrent(
            'should return false if key does not exists',
            ({ expect }) => {
                const storage = new Storage(new MemoryStorage());
                expect(storage.exists('testKey')).to.be.false;
                expect(storage.exists('testKey2', true)).to.be.false;
            },
        );

        it.concurrent(
            'should return false if key is expired',
            async ({ expect }) => {
                const storage = new Storage(new MemoryStorage());
                storage.set('testKey', 'testValue', 1, false);
                storage.set('testKey2', 'testValue', 1, true);

                await new Promise((resolve) => setTimeout(resolve, 1500));

                expect(storage.exists('testKey')).to.be.false;
                expect(storage.exists('testKey2')).to.be.false;
            },
        );
    });

    describe.concurrent('#clear', () => {
        it.concurrent(
            'should clear both local and session storage',
            ({ expect }) => {
                const storage = new Storage(new MemoryStorage());
                storage.set('key1', 'value1', null);
                storage.set('key2', 'value2', null, true);
                expect(storage.exists('key1')).to.be.true;
                expect(storage.exists('key2', true)).to.be.true;
                storage.clear();
                expect(storage.exists('key1')).to.be.false;
                expect(storage.exists('key2', true)).to.be.false;
            },
        );
    });

    describe.concurrent('#getOrDefault', () => {
        it.concurrent(
            'should return the stored value when it exists',
            ({ expect }) => {
                const storage = new Storage(new MemoryStorage());
                storage.set('testKey', 'testValue', null);
                expect(storage.getOrDefault('testKey', 'default')).toBe(
                    'testValue',
                );
            },
        );

        it.concurrent(
            'should return the default value when key does not exist',
            ({ expect }) => {
                const storage = new Storage(new MemoryStorage());
                expect(storage.getOrDefault('missing', 'default')).toBe(
                    'default',
                );
            },
        );

        it.concurrent(
            'should return the default value when key is expired',
            ({ expect }) => {
                const storer = new MemoryStorage();
                storer.set(
                    'busypeople-testkey',
                    JSON.stringify({
                        expiration: Date.now() - 1000,
                        strValue: '"testValue"',
                    }),
                );
                const storage = new Storage(storer);
                expect(storage.getOrDefault('testKey', 'fallback')).toBe(
                    'fallback',
                );
            },
        );

        it.concurrent('should work with session storage', ({ expect }) => {
            const storage = new Storage(new MemoryStorage());
            storage.set('testKey', 'testValue', null, true);
            expect(storage.getOrDefault('testKey', 'default', true)).toBe(
                'testValue',
            );
            expect(storage.getOrDefault('missing', 'default', true)).toBe(
                'default',
            );
        });
    });

    describe.concurrent('#delete', () => {
        it.concurrent('should delete key', ({ expect }) => {
            const storage = new Storage(new MemoryStorage());
            storage.set('testKey', 'testValue', null, false);
            storage.set('testKey2', 'testValue', null, true);
            expect(storage.exists('testKey')).to.be.true;
            expect(storage.exists('testKey2', true)).to.be.true;
            storage.delete('testKey');
            storage.delete('testKey2', true);
            expect(storage.exists('testKey')).to.be.false;
            expect(storage.exists('testKey2')).to.be.false;
        });
    });

    describe.concurrent('#key', () => {
        it.concurrent('throw if value is invalid JSON', ({ expect }) => {
            const storage = new Storage(new MemoryStorage());
            expect(() => storage.exists('')).to.throw(
                'Storage key cannot be empty',
            );
            expect(() => storage.exists('\t ')).to.throw(
                'Storage key cannot be empty',
            );
        });

        it.concurrent('returns the valid key', ({ expect }) => {
            const storer = new MemoryStorage();
            storer.set(
                'busypeople-testkey',
                JSON.stringify({ strValue: '"testValue"' }),
            );
            storer.set(
                'busypeople-test-testkey',
                JSON.stringify({ strValue: '"testValue2"' }),
            );
            storer.set(
                'busypeople-ni-hao-testkey',
                JSON.stringify({ strValue: '"testValue3"' }),
            );
            storer.set(
                'busypeople-ni-hao-shi-jie',
                JSON.stringify({ strValue: '"testValue4"' }),
            );

            let storage = new Storage(storer);
            expect(storage.get('testKey')).toBe('testValue');

            storage = new Storage(storer, undefined, 'test');
            expect(storage.get('testKey')).toBe('testValue2');

            storage = new Storage(storer, undefined, '你好');
            expect(storage.get('世界')).toBe('testValue4');
        });
    });

    describe.concurrent('#readStrValue', () => {
        it.concurrent('throw an error if value is not JSON', ({ expect }) => {
            const storer = new MemoryStorage();
            storer.set('busypeople-testkey', '--');
            const storage = new Storage(storer);
            expect(() => storage.get('testKey')).to.throw(
                'Invalid storage value',
            );
        });

        it.concurrent(
            'throw an error if value is not an object',
            ({ expect }) => {
                const storer = new MemoryStorage();
                storer.set('busypeople-testkey', '"testValue"');
                const storage = new Storage(storer);
                expect(() => storage.get('testKey')).to.throw(
                    'Invalid storage value',
                );
            },
        );

        it.concurrent('throw an error if value is null', ({ expect }) => {
            const storer = new MemoryStorage();
            storer.set('busypeople-testkey', 'null');
            const storage = new Storage(storer);
            expect(() => storage.get('testKey')).to.throw(
                'Invalid storage value',
            );
        });

        it.concurrent(
            'throw an error if value has not `strValue`',
            ({ expect }) => {
                const storer = new MemoryStorage();
                storer.set('busypeople-testkey', '{"expiration": 123}');
                const storage = new Storage(storer);
                expect(() => storage.get('testKey')).to.throw(
                    'Invalid storage value',
                );
            },
        );

        it.concurrent(
            'throw an error if value has a `strValue` which is not a string',
            ({ expect }) => {
                const storer = new MemoryStorage();
                storer.set(
                    'busypeople-testkey',
                    '{"expiration": 123, "strValue": 123}',
                );
                const storage = new Storage(storer);
                expect(() => storage.get('testKey')).to.throw(
                    'Invalid storage value',
                );
            },
        );

        it.concurrent(
            'throw an error if value has a `expiration` which is not a number',
            ({ expect }) => {
                const storer = new MemoryStorage();
                storer.set(
                    'busypeople-testkey',
                    '{"expiration": "hello", "strValue": "123"}',
                );
                const storage = new Storage(storer);
                expect(() => storage.get('testKey')).to.throw(
                    'Invalid storage value',
                );
            },
        );
    });
});
