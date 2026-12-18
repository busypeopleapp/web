import { safeJsonParse } from '@busypeople/lib/json/safe-parse';

import { describe, it } from 'vitest';

describe.concurrent('@busypeople/lib/json/safe-parse', () => {
    describe.concurrent('safeJsonParse()', () => {
        it.concurrent('parses a JSON object', ({ expect }) => {
            expect(safeJsonParse('{"a":1,"b":"x"}')).toEqual({
                a: 1,
                b: 'x',
            });
        });

        it.concurrent('parses a JSON array', ({ expect }) => {
            expect(safeJsonParse('[1,2,3]')).toEqual([1, 2, 3]);
        });

        it.concurrent('parses primitives', ({ expect }) => {
            expect(safeJsonParse('42')).toBe(42);
            expect(safeJsonParse('"hello"')).toBe('hello');
            expect(safeJsonParse('true')).toBe(true);
            expect(safeJsonParse('null')).toBeNull();
        });

        it.concurrent('returns null for null input', ({ expect }) => {
            expect(safeJsonParse(null)).toBeNull();
        });

        it.concurrent('returns null for undefined input', ({ expect }) => {
            expect(safeJsonParse(undefined)).toBeNull();
        });

        it.concurrent('returns null for empty string', ({ expect }) => {
            expect(safeJsonParse('')).toBeNull();
        });

        it.concurrent('returns null for malformed JSON', ({ expect }) => {
            expect(safeJsonParse('{not json')).toBeNull();
            expect(safeJsonParse('{"a":}')).toBeNull();
            expect(safeJsonParse('[1,2,')).toBeNull();
        });

        it.concurrent(
            'returns the parsed value typed via the generic',
            ({ expect }) => {
                interface ISettings {
                    root_path: string;
                }
                const parsed = safeJsonParse<ISettings>('{"root_path":"/tmp"}');
                expect(parsed?.root_path).toBe('/tmp');
            },
        );
    });
});
