import {
    parseUrlEnum,
    parseUrlEnumList,
    parseUrlFlag,
    parseUrlList,
    parseUrlOrderedKeys,
    parseUrlTriBool,
    serializeUrlFlag,
    serializeUrlList,
    serializeUrlOrderedKeys,
    serializeUrlTriBool,
} from '@busypeople/lib/url/params';

import { describe, it } from 'vitest';

describe.concurrent('@busypeople/lib/url/params', () => {
    describe.concurrent('parseUrlFlag()', () => {
        it.concurrent('accepts 1/true/yes case-insensitively', ({ expect }) => {
            expect(parseUrlFlag('1')).toBe(true);
            expect(parseUrlFlag('true')).toBe(true);
            expect(parseUrlFlag('TRUE')).toBe(true);
            expect(parseUrlFlag('TrUe')).toBe(true);
            expect(parseUrlFlag('yes')).toBe(true);
            expect(parseUrlFlag('yEs')).toBe(true);
            expect(parseUrlFlag('YES')).toBe(true);
        });
        it.concurrent('rejects other tokens', ({ expect }) => {
            expect(parseUrlFlag('0')).toBe(false);
            expect(parseUrlFlag('false')).toBe(false);
            expect(parseUrlFlag('no')).toBe(false);
            expect(parseUrlFlag('on')).toBe(false);
            expect(parseUrlFlag('y')).toBe(false);
            expect(parseUrlFlag('')).toBe(false);
            expect(parseUrlFlag(null)).toBe(false);
        });
    });

    describe.concurrent('parseUrlTriBool()', () => {
        it.concurrent('parses truthy tokens', ({ expect }) => {
            expect(parseUrlTriBool('1')).toBe(true);
            expect(parseUrlTriBool('true')).toBe(true);
            expect(parseUrlTriBool('TRUE')).toBe(true);
            expect(parseUrlTriBool('yes')).toBe(true);
            expect(parseUrlTriBool('YeS')).toBe(true);
        });
        it.concurrent('parses falsy tokens', ({ expect }) => {
            expect(parseUrlTriBool('0')).toBe(false);
            expect(parseUrlTriBool('false')).toBe(false);
            expect(parseUrlTriBool('fAlse')).toBe(false);
            expect(parseUrlTriBool('no')).toBe(false);
            expect(parseUrlTriBool('No')).toBe(false);
        });
        it.concurrent(
            'returns undefined for unknown / missing',
            ({ expect }) => {
                expect(parseUrlTriBool('maybe')).toBeUndefined();
                expect(parseUrlTriBool('on')).toBeUndefined();
                expect(parseUrlTriBool('y')).toBeUndefined();
                expect(parseUrlTriBool('')).toBeUndefined();
                expect(parseUrlTriBool(null)).toBeUndefined();
            },
        );
    });

    describe.concurrent('parseUrlList()', () => {
        it.concurrent('splits and filters empties; null → []', ({ expect }) => {
            expect(parseUrlList(null)).toEqual([]);
            expect(parseUrlList('')).toEqual([]);
            expect(parseUrlList('a')).toEqual(['a']);
            expect(parseUrlList('a,b,c')).toEqual(['a', 'b', 'c']);
            expect(parseUrlList(',a,,b,')).toEqual(['a', 'b']);
        });
    });

    describe.concurrent('parseUrlEnum()', () => {
        const allowed = ['asc', 'desc'] as const;
        type Order = (typeof allowed)[number];

        it.concurrent(
            'returns the matched value when allowed',
            ({ expect }) => {
                expect(parseUrlEnum<Order>('asc', allowed, 'asc')).toBe('asc');
                expect(parseUrlEnum<Order>('desc', allowed, 'asc')).toBe(
                    'desc',
                );
            },
        );
        it.concurrent('falls back when invalid or missing', ({ expect }) => {
            expect(parseUrlEnum<Order>('nope', allowed, 'asc')).toBe('asc');
            expect(parseUrlEnum<Order>(null, allowed, 'desc')).toBe('desc');
            expect(parseUrlEnum<Order>('', allowed, 'asc')).toBe('asc');
        });
    });

    describe.concurrent('parseUrlEnumList()', () => {
        const allowed = ['a', 'b', 'c'] as const;

        it.concurrent(
            'filters to allowed, preserves order, dedups',
            ({ expect }) => {
                expect(parseUrlEnumList('a,b,c', allowed)).toEqual([
                    'a',
                    'b',
                    'c',
                ]);
                expect(parseUrlEnumList('c,a', allowed)).toEqual(['c', 'a']);
                expect(parseUrlEnumList('a,a,b,b', allowed)).toEqual([
                    'a',
                    'b',
                ]);
                expect(parseUrlEnumList('x,b,y,a', allowed)).toEqual([
                    'b',
                    'a',
                ]);
                expect(parseUrlEnumList(null, allowed)).toEqual([]);
            },
        );
    });

    describe.concurrent('parseUrlOrderedKeys()', () => {
        const defaults = ['a', 'b', 'c', 'd'] as const;

        it.concurrent(
            'returns defaults when value is null/empty',
            ({ expect }) => {
                expect(parseUrlOrderedKeys(null, defaults)).toEqual([
                    'a',
                    'b',
                    'c',
                    'd',
                ]);
                expect(parseUrlOrderedKeys('', defaults)).toEqual([
                    'a',
                    'b',
                    'c',
                    'd',
                ]);
            },
        );
        it.concurrent(
            'keeps URL order and appends missing keys',
            ({ expect }) => {
                expect(parseUrlOrderedKeys('c,a', defaults)).toEqual([
                    'c',
                    'a',
                    'b',
                    'd',
                ]);
            },
        );
        it.concurrent('drops unknown and duplicate entries', ({ expect }) => {
            expect(parseUrlOrderedKeys('x,b,a,a,z', defaults)).toEqual([
                'b',
                'a',
                'c',
                'd',
            ]);
        });
    });

    describe.concurrent('serializeUrlFlag()', () => {
        it.concurrent('1 when on; undefined when off', ({ expect }) => {
            expect(serializeUrlFlag(true)).toBe('1');
            expect(serializeUrlFlag(false)).toBeUndefined();
        });
    });

    describe.concurrent('serializeUrlTriBool()', () => {
        it.concurrent(
            'encodes true/false; undefined for unset',
            ({ expect }) => {
                expect(serializeUrlTriBool(true)).toBe('true');
                expect(serializeUrlTriBool(false)).toBe('false');
                expect(serializeUrlTriBool(undefined)).toBeUndefined();
            },
        );
    });

    describe.concurrent('serializeUrlList()', () => {
        it.concurrent('joins; undefined for empty', ({ expect }) => {
            expect(serializeUrlList(['a', 'b'])).toBe('a,b');
            expect(serializeUrlList([])).toBeUndefined();
        });
    });

    describe.concurrent('serializeUrlOrderedKeys()', () => {
        const defaults = ['a', 'b', 'c'] as const;
        it.concurrent('undefined when value matches defaults', ({ expect }) => {
            expect(
                serializeUrlOrderedKeys(['a', 'b', 'c'], defaults),
            ).toBeUndefined();
        });
        it.concurrent('joins when reordered', ({ expect }) => {
            expect(serializeUrlOrderedKeys(['c', 'a', 'b'], defaults)).toBe(
                'c,a,b',
            );
        });
    });
});
